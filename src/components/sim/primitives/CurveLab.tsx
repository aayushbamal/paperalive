"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import { safeEvalNumber } from "@/lib/math/safe-eval";
import type { CurveLabModelSchema } from "@/lib/schemas/simulation";

export type CurveLabModel = z.infer<typeof CurveLabModelSchema>;

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

const SAMPLE_COUNT = 120;
const SVG_W = 600;
const SVG_H = 310;
const MARGIN = { top: 20, right: 24, bottom: 44, left: 56 };
const PLOT_W = SVG_W - MARGIN.left - MARGIN.right;
const PLOT_H = SVG_H - MARGIN.top - MARGIN.bottom;

function formatTick(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs === 0) return "0";
  if (abs >= 1000) return `${(v / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  if (abs >= 10) return v.toFixed(abs % 1 === 0 ? 0 : 1);
  if (abs >= 1) return v.toFixed(abs % 1 === 0 ? 0 : 2);
  if (abs >= 0.01) return v.toFixed(2);
  return v.toExponential(1);
}

function formatExact(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs === 0) return "0";
  if (abs >= 1000) return v.toFixed(1);
  if (abs >= 1) return v.toFixed(3).replace(/\.?0+$/, "");
  if (abs >= 0.001) return v.toFixed(4).replace(/\.?0+$/, "");
  return v.toExponential(2);
}

function makeTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [min];
  const step = (max - min) / (count - 1);
  return Array.from({ length: count }, (_, i) => min + step * i);
}

function metricsEqual(a: Record<string, number> | null, b: Record<string, number>): boolean {
  if (!a) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysB.every((k) => k in a && Math.abs(a[k] - b[k]) < 1e-9);
}

interface SampledSeries {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  ys: Array<number | null>;
  validCount: number;
  path: string;
}

export function CurveLab({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<CurveLabModel>) {
  const clipId = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const onMetricChangeRef = useRef(onMetricChange);
  const lastMetricsRef = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    onMetricChangeRef.current = onMetricChange;
  }, [onMetricChange]);

  const xMin = model.xMin;
  const xMax = model.xMax > model.xMin ? model.xMax : model.xMin + 1;
  const yMin = model.yMin;
  const yMax = model.yMax > model.yMin ? model.yMax : model.yMin + 1;

  const toSvgX = (x: number) => MARGIN.left + ((x - xMin) / (xMax - xMin)) * PLOT_W;
  const toSvgY = (y: number) => {
    const raw = MARGIN.top + (1 - (y - yMin) / (yMax - yMin)) * PLOT_H;
    return Math.max(MARGIN.top - 1000, Math.min(MARGIN.top + PLOT_H + 1000, raw));
  };

  const computed = useMemo(() => {
    const xs: number[] = [];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      xs.push(xMin + ((xMax - xMin) * i) / (SAMPLE_COUNT - 1));
    }

    const sampled: SampledSeries[] = model.series.map((s) => {
      const ys: Array<number | null> = [];
      let validCount = 0;
      const parts: string[] = [];
      let penDown = false;

      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const y = safeEvalNumber(s.expr, { ...values, x: xs[i] });
        if (y === null || !Number.isFinite(y)) {
          ys.push(null);
          penDown = false;
          continue;
        }
        ys.push(y);
        validCount += 1;
        const sx = MARGIN.left + ((xs[i] - xMin) / (xMax - xMin)) * PLOT_W;
        const rawSy = MARGIN.top + (1 - (y - yMin) / (yMax - yMin)) * PLOT_H;
        const sy = Math.max(MARGIN.top - 1000, Math.min(MARGIN.top + PLOT_H + 1000, rawSy));
        parts.push(`${penDown ? "L" : "M"}${sx.toFixed(2)},${sy.toFixed(2)}`);
        penDown = true;
      }

      return {
        id: s.id,
        label: s.label,
        color: s.color,
        dashed: s.dashed,
        ys,
        validCount,
        path: parts.join(" "),
      };
    });

    // Shaded region between two series when requested
    let shadePath = "";
    let shadeColor = "#0F766E";
    if (model.shadeBetween) {
      const [idA, idB] = model.shadeBetween;
      const sA = sampled.find((s) => s.id === idA);
      const sB = sampled.find((s) => s.id === idB);
      if (sA && sB) {
        shadeColor = sA.color;
        const segs: string[] = [];
        let run: number[] = [];
        const flushRun = () => {
          if (run.length < 2) {
            run = [];
            return;
          }
          const topParts = run.map((idx, k) => {
            const sx = MARGIN.left + ((xs[idx] - xMin) / (xMax - xMin)) * PLOT_W;
            const rawSy = MARGIN.top + (1 - ((sA.ys[idx] as number) - yMin) / (yMax - yMin)) * PLOT_H;
            const sy = Math.max(MARGIN.top - 1000, Math.min(MARGIN.top + PLOT_H + 1000, rawSy));
            return `${k === 0 ? "M" : "L"}${sx.toFixed(2)},${sy.toFixed(2)}`;
          });
          const botParts = [...run].reverse().map((idx) => {
            const sx = MARGIN.left + ((xs[idx] - xMin) / (xMax - xMin)) * PLOT_W;
            const rawSy = MARGIN.top + (1 - ((sB.ys[idx] as number) - yMin) / (yMax - yMin)) * PLOT_H;
            const sy = Math.max(MARGIN.top - 1000, Math.min(MARGIN.top + PLOT_H + 1000, rawSy));
            return `L${sx.toFixed(2)},${sy.toFixed(2)}`;
          });
          segs.push(`${topParts.join(" ")} ${botParts.join(" ")} Z`);
          run = [];
        };

        for (let i = 0; i < SAMPLE_COUNT; i++) {
          if (sA.ys[i] !== null && sB.ys[i] !== null) {
            run.push(i);
          } else {
            flushRun();
          }
        }
        flushRun();
        shadePath = segs.join(" ");
      }
    }

    // Automatic intersection detection between shadeBetween pair or first two series
    let intersection: { x: number; y: number } | null = null;
    const rawA = model.shadeBetween
      ? model.series.find((s) => s.id === model.shadeBetween![0])
      : model.series[0];
    const rawB = model.shadeBetween
      ? model.series.find((s) => s.id === model.shadeBetween![1])
      : model.series[1];
    const serA = rawA ? sampled.find((s) => s.id === rawA.id) : undefined;
    const serB = rawB ? sampled.find((s) => s.id === rawB.id) : undefined;

    if (rawA && rawB && serA && serB) {
      let fallbackCross: { x: number; y: number } | null = null;
      for (let i = 1; i < SAMPLE_COUNT; i++) {
        const a0 = serA.ys[i - 1];
        const b0 = serB.ys[i - 1];
        const a1 = serA.ys[i];
        const b1 = serB.ys[i];
        if (a0 === null || b0 === null || a1 === null || b1 === null) continue;
        const d0 = a0 - b0;
        const d1 = a1 - b1;
        if (d0 === 0 && d1 === 0) continue;
        if (d0 === 0 && i >= 2) {
          const aPrev = serA.ys[i - 2];
          const bPrev = serB.ys[i - 2];
          if (aPrev !== null && bPrev !== null && (aPrev - bPrev) * d1 < 0) {
            const cx = xs[i - 1];
            const cy = a0;
            if (Number.isFinite(cx) && Number.isFinite(cy)) {
              if (!fallbackCross) fallbackCross = { x: cx, y: cy };
              if (cy >= yMin && cy <= yMax) {
                intersection = { x: cx, y: cy };
                break;
              }
            }
          }
          continue;
        }
        if (d0 * d1 < 0) {
          // Refine crossing via short bisection for exact marker placement
          let lo = xs[i - 1];
          let hi = xs[i];
          let dLo = d0;
          let cx = lo + (hi - lo) * (Math.abs(d0) / (Math.abs(d0) + Math.abs(d1)));
          let cy = a0 + (a1 - a0) * (Math.abs(d0) / (Math.abs(d0) + Math.abs(d1)));

          for (let step = 0; step < 6; step++) {
            const mid = 0.5 * (lo + hi);
            const ma = safeEvalNumber(rawA.expr, { ...values, x: mid });
            const mb = safeEvalNumber(rawB.expr, { ...values, x: mid });
            if (ma === null || mb === null) break;
            const dMid = ma - mb;
            cx = mid;
            cy = 0.5 * (ma + mb);
            if (Math.abs(dMid) < 1e-7) break;
            if (dLo * dMid <= 0) {
              hi = mid;
            } else {
              lo = mid;
              dLo = dMid;
            }
          }

          if (Number.isFinite(cx) && Number.isFinite(cy)) {
            if (!fallbackCross) fallbackCross = { x: cx, y: cy };
            if (cy >= yMin && cy <= yMax) {
              intersection = { x: cx, y: cy };
              break;
            }
          }
        }
      }
      if (!intersection && fallbackCross) {
        intersection = fallbackCross;
      }
    }

    const firstY = sampled[0]?.ys.find((v): v is number => v !== null && Number.isFinite(v));
    const metrics: Record<string, number> = intersection
      ? { crossX: intersection.x, crossY: intersection.y }
      : firstY !== undefined
        ? { firstY }
        : {};

    return { xs, sampled, shadePath, shadeColor, intersection, metrics };
  }, [model.series, model.shadeBetween, xMin, xMax, yMin, yMax, values]);

  useEffect(() => {
    const cb = onMetricChangeRef.current;
    if (!cb || Object.keys(computed.metrics).length === 0) return;
    if (!metricsEqual(lastMetricsRef.current, computed.metrics)) {
      lastMetricsRef.current = computed.metrics;
      cb(computed.metrics);
    }
  }, [computed.metrics]);

  const xTicks = useMemo(() => makeTicks(xMin, xMax, 5), [xMin, xMax]);
  const yTicks = useMemo(() => makeTicks(yMin, yMax, 5), [yMin, yMax]);

  const handlePointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const ratio = Math.max(0, Math.min(1, (svgX - MARGIN.left) / PLOT_W));
    const idx = Math.round(ratio * (SAMPLE_COUNT - 1));
    setHoverIdx(idx);
  };

  const hoverX = hoverIdx !== null ? computed.xs[hoverIdx] : null;
  const hoverSvgX = hoverX !== null ? toSvgX(hoverX) : null;
  const crossInView =
    computed.intersection !== null &&
    computed.intersection.y >= yMin &&
    computed.intersection.y <= yMax;

  const tooltipOnLeft = hoverIdx !== null && hoverIdx > SAMPLE_COUNT * 0.6;
  const tooltipLeftPct = hoverSvgX !== null ? (hoverSvgX / SVG_W) * 100 : 50;

  return (
    <div className="flex flex-col gap-3">
      {/* Header legend + optional equation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {computed.sampled.map((s) => (
            <div key={s.id} className="flex items-center gap-1.5 text-xs text-[#18181B]">
              <svg width="18" height="8" aria-hidden="true" className="shrink-0">
                <line
                  x1="0"
                  y1="4"
                  x2="18"
                  y2="4"
                  stroke={s.color}
                  strokeWidth="2.25"
                  strokeDasharray={s.dashed ? "4 3" : undefined}
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-medium">{s.label}</span>
              {s.validCount === 0 && (
                <span className="rounded bg-[#FEF2F2] px-1 py-0.5 text-[10px] text-[#DC2626]">
                  no finite pts
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {computed.intersection && (
            <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Cross ({formatExact(computed.intersection.x)}, {formatExact(computed.intersection.y)})
            </span>
          )}
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
      </div>

      {/* Responsive SVG Plot Stage */}
      <div
        className="relative w-full overflow-hidden rounded-lg border border-[#E4E4E7] bg-white"
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`Curve chart of ${model.yLabel} versus ${model.xLabel}`}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} />
            </clipPath>
          </defs>

          {/* Clean white plot interior */}
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={PLOT_W}
            height={PLOT_H}
            fill="#FFFFFF"
            rx="4"
          />

          {/* Horizontal & vertical gridlines */}
          {yTicks.map((t, idx) => {
            const sy = toSvgY(t);
            return (
              <g key={`yg-${idx}`}>
                <line
                  x1={MARGIN.left}
                  y1={sy}
                  x2={MARGIN.left + PLOT_W}
                  y2={sy}
                  stroke="#E4E4E7"
                  strokeWidth="1"
                  strokeDasharray={idx === 0 || idx === yTicks.length - 1 ? undefined : "3 3"}
                  strokeOpacity={idx === 0 || idx === yTicks.length - 1 ? 0.9 : 0.7}
                />
                <text
                  x={MARGIN.left - 8}
                  y={sy + 3.5}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatTick(t)}
                </text>
              </g>
            );
          })}

          {xTicks.map((t, idx) => {
            const sx = toSvgX(t);
            return (
              <g key={`xg-${idx}`}>
                <line
                  x1={sx}
                  y1={MARGIN.top}
                  x2={sx}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#E4E4E7"
                  strokeWidth="1"
                  strokeDasharray={idx === 0 || idx === xTicks.length - 1 ? undefined : "3 3"}
                  strokeOpacity={idx === 0 || idx === xTicks.length - 1 ? 0.9 : 0.65}
                />
                <text
                  x={sx}
                  y={MARGIN.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatTick(t)}
                </text>
              </g>
            );
          })}

          {/* Subtle zero reference axes when strictly inside range */}
          {yMin < 0 && yMax > 0 && (
            <line
              x1={MARGIN.left}
              y1={toSvgY(0)}
              x2={MARGIN.left + PLOT_W}
              y2={toSvgY(0)}
              stroke="#A1A1AA"
              strokeWidth="1"
            />
          )}
          {xMin < 0 && xMax > 0 && (
            <line
              x1={toSvgX(0)}
              y1={MARGIN.top}
              x2={toSvgX(0)}
              y2={MARGIN.top + PLOT_H}
              stroke="#A1A1AA"
              strokeWidth="1"
            />
          )}

          {/* Axis labels */}
          <text
            x={MARGIN.left + PLOT_W / 2}
            y={SVG_H - 10}
            textAnchor="middle"
            fill="#52525B"
            fontSize="11"
            fontWeight="500"
          >
            {model.xLabel}
          </text>
          <text
            x={16}
            y={MARGIN.top + PLOT_H / 2}
            textAnchor="middle"
            fill="#52525B"
            fontSize="11"
            fontWeight="500"
            transform={`rotate(-90 16 ${MARGIN.top + PLOT_H / 2})`}
          >
            {model.yLabel}
          </text>

          {/* Clipped curves, shade, and markers */}
          <g clipPath={`url(#${clipId})`}>
            {computed.shadePath && (
              <path d={computed.shadePath} fill={computed.shadeColor} fillOpacity="0.13" />
            )}

            {computed.sampled.map((s) =>
              s.path ? (
                <path
                  key={s.id}
                  d={s.path}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.3"
                  strokeDasharray={s.dashed ? "6 4" : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null,
            )}

            {/* Intersection guide hairlines & marker */}
            {crossInView && computed.intersection && (
              <g>
                <line
                  x1={toSvgX(computed.intersection.x)}
                  y1={toSvgY(computed.intersection.y)}
                  x2={toSvgX(computed.intersection.x)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#D97706"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.7"
                />
                <line
                  x1={MARGIN.left}
                  y1={toSvgY(computed.intersection.y)}
                  x2={toSvgX(computed.intersection.x)}
                  y2={toSvgY(computed.intersection.y)}
                  stroke="#D97706"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.7"
                />
                <circle
                  cx={toSvgX(computed.intersection.x)}
                  cy={toSvgY(computed.intersection.y)}
                  r="6"
                  fill="#FDE68A"
                  fillOpacity="0.6"
                />
                <circle
                  cx={toSvgX(computed.intersection.x)}
                  cy={toSvgY(computed.intersection.y)}
                  r="4"
                  fill="#D97706"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </g>
            )}

            {/* Hover crosshair & dots */}
            {hoverIdx !== null && hoverSvgX !== null && (
              <g>
                <line
                  x1={hoverSvgX}
                  y1={MARGIN.top}
                  x2={hoverSvgX}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#71717A"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.8"
                />
                {computed.sampled.map((s) => {
                  const yv = s.ys[hoverIdx];
                  if (yv === null || !Number.isFinite(yv)) return null;
                  return (
                    <circle
                      key={`hd-${s.id}`}
                      cx={hoverSvgX}
                      cy={toSvgY(yv)}
                      r="4"
                      fill={s.color}
                      stroke="#FFFFFF"
                      strokeWidth="1.75"
                    />
                  );
                })}
              </g>
            )}
          </g>

          {/* Crisp plot border */}
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={PLOT_W}
            height={PLOT_H}
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="1"
          />

          {/* Interactive pointer overlay */}
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={PLOT_W}
            height={PLOT_H}
            fill="transparent"
            className="cursor-crosshair"
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerMove}
            onPointerLeave={() => setHoverIdx(null)}
          />
        </svg>

        {/* Floating crosshair tooltip */}
        {hoverIdx !== null && hoverX !== null && (
          <div
            className="pointer-events-none absolute top-3 z-10 min-w-[138px] rounded-lg border border-[#E4E4E7] bg-white/95 px-2.5 py-2 backdrop-blur-sm"
            style={
              tooltipOnLeft
                ? { right: `calc(${100 - tooltipLeftPct}% + 10px)` }
                : { left: `calc(${tooltipLeftPct}% + 10px)` }
            }
          >
            <div className="font-mono-num mb-1 border-b border-[#E4E4E7] pb-1 text-[10px] font-medium text-[#52525B]">
              {model.xLabel} = <span className="text-[#18181B]">{formatExact(hoverX)}</span>
            </div>
            <div className="flex flex-col gap-1">
              {computed.sampled.map((s) => {
                const yv = s.ys[hoverIdx];
                return (
                  <div
                    key={`tt-${s.id}`}
                    className="flex items-center justify-between gap-3 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 text-[#52525B]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate">{s.label}</span>
                    </span>
                    <span className="font-mono-num font-medium text-[#18181B]">
                      {yv !== null ? formatExact(yv) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
