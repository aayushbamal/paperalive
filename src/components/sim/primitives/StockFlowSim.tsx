"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import {
  simulateCompoundGrowth,
  simulateQueueMm1,
  simulateSirEpidemic,
  simulateSupplyDemand,
} from "@/lib/engines/stock-flow";
import type { StockFlowModelSchema } from "@/lib/schemas/simulation";

export type StockFlowModel = z.infer<typeof StockFlowModelSchema>;

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

const SVG_W = 600;
const SVG_H = 290;
const MARGIN = { top: 20, right: 24, bottom: 42, left: 58 };
const PLOT_W = SVG_W - MARGIN.left - MARGIN.right;
const PLOT_H = SVG_H - MARGIN.top - MARGIN.bottom;

function metricsEqual(a: Record<string, number> | null, b: Record<string, number>): boolean {
  if (!a) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysB.every((k) => k in a && Math.abs(a[k] - b[k]) < 1e-9);
}

function makeTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [min];
  const step = (max - min) / (count - 1);
  return Array.from({ length: count }, (_, i) => min + step * i);
}

function formatCompact(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs === 0) return "0";
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(v / 1000).toFixed(0)}k`;
  if (abs >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (abs >= 10) return v.toFixed(0);
  if (abs >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

function formatCurrency(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2,
  }).format(v);
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  const d: string[] = [`M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d.push(`Q${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)} ${mx.toFixed(2)},${my.toFixed(2)}`);
  }
  const last = pts[pts.length - 1];
  d.push(`L${last.x.toFixed(2)},${last.y.toFixed(2)}`);
  return d.join(" ");
}

function MetricPill({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "teal" | "amber" | "danger";
}) {
  const toneClass =
    tone === "teal"
      ? "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
      : tone === "amber"
        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
        : tone === "danger"
          ? "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
          : "border-[#E4E4E7] bg-white text-[#18181B]";
  return (
    <div className={`flex flex-col rounded-lg border px-2.5 py-1.5 ${toneClass}`}>
      <span className="text-[10px] font-medium tracking-wide opacity-80">{label}</span>
      <span className="font-mono-num text-xs font-semibold">{value}</span>
    </div>
  );
}

export function StockFlowSim({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<StockFlowModel>) {
  const clipId = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const onMetricChangeRef = useRef(onMetricChange);
  const lastMetricsRef = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    onMetricChangeRef.current = onMetricChange;
  }, [onMetricChange]);

  const supplyDemand = useMemo(() => {
    if (model.engine !== "supply_demand") return null;
    const demandIntercept = values.demandIntercept ?? 100;
    const demandSlope = values.demandSlope ?? 2;
    const supplyIntercept = values.supplyIntercept ?? 15;
    const supplySlope = values.supplySlope ?? 1.2;
    return {
      demandIntercept,
      supplyIntercept,
      ...simulateSupplyDemand({
        demandIntercept,
        demandSlope,
        supplyIntercept,
        supplySlope,
      }),
    };
  }, [model.engine, values]);

  const sir = useMemo(() => {
    if (model.engine !== "sir_epidemic") return null;
    const beta = values.beta ?? 0.4;
    const gamma = values.gamma ?? 0.14;
    const initialInfected = values.initialInfected ?? 0.01;
    return simulateSirEpidemic({
      beta,
      gamma,
      initialInfected,
      days: model.horizon ?? 120,
    });
  }, [model.engine, values, model.horizon]);

  const queue = useMemo(() => {
    if (model.engine !== "queue_mm1") return null;
    const arrivalRate = values.arrivalRate ?? 5;
    const serviceRate = values.serviceRate ?? 8;
    return {
      arrivalRate,
      serviceRate,
      ...simulateQueueMm1({ arrivalRate, serviceRate }),
    };
  }, [model.engine, values]);

  const compound = useMemo(() => {
    if (model.engine !== "compound_growth") return null;
    const principal = values.principal ?? 1000;
    const rate = values.rate ?? 0.1;
    const years = values.years ?? 20;
    const compoundsPerYear = values.compoundsPerYear ?? 12;
    const res = simulateCompoundGrowth({ principal, rate, years, compoundsPerYear });
    const last = res.points[res.points.length - 1];
    return {
      principal,
      rate,
      years: Math.max(1, Math.min(60, Math.round(years))),
      compoundsPerYear,
      points: res.points,
      finalValue: last?.value ?? principal,
      simpleFinal: last?.simpleValue ?? principal,
    };
  }, [model.engine, values]);

  const metrics = useMemo((): Record<string, number> => {
    if (supplyDemand) {
      return { eqPrice: supplyDemand.eqPrice, eqQty: supplyDemand.eqQty };
    }
    if (sir) {
      return { r0: sir.r0, peakInfected: sir.peakInfected, peakDay: sir.peakDay };
    }
    if (queue) {
      return {
        utilization: queue.utilization,
        avgWait: queue.avgWait,
        unstable: queue.unstable ? 1 : 0,
      };
    }
    if (compound) {
      return { finalValue: compound.finalValue };
    }
    return {};
  }, [supplyDemand, sir, queue, compound]);

  useEffect(() => {
    const cb = onMetricChangeRef.current;
    if (!cb || Object.keys(metrics).length === 0) return;
    if (!metricsEqual(lastMetricsRef.current, metrics)) {
      lastMetricsRef.current = metrics;
      cb(metrics);
    }
  }, [metrics]);

  const handlePointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const r = Math.max(0, Math.min(1, (svgX - MARGIN.left) / PLOT_W));
    setHoverRatio(r);
  };

  if (supplyDemand) {
    const maxQ = supplyDemand.points[supplyDemand.points.length - 1]?.q ?? 40;
    const maxP = Math.max(
      20,
      supplyDemand.demandIntercept * 1.1,
      ...supplyDemand.points.map((p) => Math.max(p.demandPrice, p.supplyPrice)),
    );
    const toX = (q: number) => MARGIN.left + (q / Math.max(1e-6, maxQ)) * PLOT_W;
    const toY = (p: number) => MARGIN.top + (1 - p / Math.max(1e-6, maxP)) * PLOT_H;

    const demandPath = supplyDemand.points
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.q).toFixed(2)},${toY(p.demandPrice).toFixed(2)}`)
      .join(" ");
    const supplyPath = supplyDemand.points
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.q).toFixed(2)},${toY(p.supplyPrice).toFixed(2)}`)
      .join(" ");

    const eqX = toX(supplyDemand.eqQty);
    const eqY = toY(supplyDemand.eqPrice);
    const hasTrade = supplyDemand.eqQty > 0.01;
    const csTopY = toY(supplyDemand.demandIntercept);
    const psBotY = toY(Math.max(0, supplyDemand.supplyIntercept));

    const hoverIdx =
      hoverRatio !== null ? Math.round(hoverRatio * (supplyDemand.points.length - 1)) : null;
    const hoverPt = hoverIdx !== null ? supplyDemand.points[hoverIdx] : null;

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#18181B]">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#0F766E]" /> Demand
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#D97706]" /> Supply
            </span>
            {!hasTrade && (
              <span className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#DC2626]">
                No trade equilibrium
              </span>
            )}
          </div>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>

        <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full select-none"
            role="img"
            aria-label="Supply and demand curves with consumer and producer surplus"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} />
              </clipPath>
            </defs>
            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="#FFFFFF" />

            {makeTicks(0, maxP, 5).map((t, i) => (
              <g key={`py-${i}`}>
                <line
                  x1={MARGIN.left}
                  y1={toY(t)}
                  x2={MARGIN.left + PLOT_W}
                  y2={toY(t)}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                  strokeOpacity="0.8"
                />
                <text
                  x={MARGIN.left - 8}
                  y={toY(t) + 3.5}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatCompact(t)}
                </text>
              </g>
            ))}

            {makeTicks(0, maxQ, 5).map((t, i) => (
              <g key={`qx-${i}`}>
                <line
                  x1={toX(t)}
                  y1={MARGIN.top}
                  x2={toX(t)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                  strokeOpacity="0.7"
                />
                <text
                  x={toX(t)}
                  y={MARGIN.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatCompact(t)}
                </text>
              </g>
            ))}

            <g clipPath={`url(#${clipId})`}>
              {hasTrade && (
                <>
                  <polygon
                    points={`${MARGIN.left},${csTopY} ${eqX},${eqY} ${MARGIN.left},${eqY}`}
                    fill="#0F766E"
                    fillOpacity="0.14"
                  />
                  <polygon
                    points={`${MARGIN.left},${psBotY} ${eqX},${eqY} ${MARGIN.left},${eqY}`}
                    fill="#D97706"
                    fillOpacity="0.14"
                  />
                  {eqX - MARGIN.left > 48 && eqY - csTopY > 24 && (
                    <text
                      x={MARGIN.left + (eqX - MARGIN.left) * 0.28}
                      y={eqY - (eqY - csTopY) * 0.28}
                      fill="#0F766E"
                      fontSize="10"
                      fontWeight="600"
                    >
                      CS
                    </text>
                  )}
                  {eqX - MARGIN.left > 48 && psBotY - eqY > 24 && (
                    <text
                      x={MARGIN.left + (eqX - MARGIN.left) * 0.28}
                      y={eqY + (psBotY - eqY) * 0.4}
                      fill="#B45309"
                      fontSize="10"
                      fontWeight="600"
                    >
                      PS
                    </text>
                  )}
                </>
              )}

              <path d={demandPath} fill="none" stroke="#0F766E" strokeWidth="2.4" strokeLinecap="round" />
              <path d={supplyPath} fill="none" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />

              {hasTrade && (
                <g>
                  <line
                    x1={eqX}
                    y1={eqY}
                    x2={eqX}
                    y2={MARGIN.top + PLOT_H}
                    stroke="#52525B"
                    strokeDasharray="4 3"
                    strokeWidth="1"
                  />
                  <line
                    x1={MARGIN.left}
                    y1={eqY}
                    x2={eqX}
                    y2={eqY}
                    stroke="#52525B"
                    strokeDasharray="4 3"
                    strokeWidth="1"
                  />
                  <circle cx={eqX} cy={eqY} r="7" fill="#FDE68A" fillOpacity="0.55" />
                  <circle cx={eqX} cy={eqY} r="4.5" fill="#18181B" stroke="#FFFFFF" strokeWidth="1.8" />
                </g>
              )}

              {hoverPt && (
                <g>
                  <line
                    x1={toX(hoverPt.q)}
                    y1={MARGIN.top}
                    x2={toX(hoverPt.q)}
                    y2={MARGIN.top + PLOT_H}
                    stroke="#71717A"
                    strokeDasharray="3 3"
                  />
                  <circle cx={toX(hoverPt.q)} cy={toY(hoverPt.demandPrice)} r="3.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.5" />
                  <circle cx={toX(hoverPt.q)} cy={toY(hoverPt.supplyPrice)} r="3.5" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
                </g>
              )}
            </g>

            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="#E4E4E7" />
            <text x={MARGIN.left + PLOT_W / 2} y={SVG_H - 9} textAnchor="middle" fill="#52525B" fontSize="11" fontWeight="500">
              Quantity (Q)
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
              Price (P)
            </text>
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={PLOT_W}
              height={PLOT_H}
              fill="transparent"
              className="cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverRatio(null)}
            />
          </svg>

          {hoverPt && (
            <div
              className="pointer-events-none absolute top-3 z-10 rounded-lg border border-[#E4E4E7] bg-white/95 px-2.5 py-1.5 text-[11px] backdrop-blur-sm"
              style={
                (hoverRatio ?? 0) > 0.6
                  ? { right: `calc(${(1 - (toX(hoverPt.q) / SVG_W)) * 100}% + 10px)` }
                  : { left: `calc(${(toX(hoverPt.q) / SVG_W) * 100}% + 10px)` }
              }
            >
              <div className="font-mono-num text-[10px] text-[#52525B]">Q = {hoverPt.q.toFixed(1)}</div>
              <div className="font-mono-num text-[#0F766E]">Demand: {hoverPt.demandPrice.toFixed(1)}</div>
              <div className="font-mono-num text-[#B45309]">Supply: {hoverPt.supplyPrice.toFixed(1)}</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MetricPill label="Eq Price (P*)" value={formatCurrency(supplyDemand.eqPrice)} />
          <MetricPill label="Eq Qty (Q*)" value={supplyDemand.eqQty.toFixed(1)} />
          <MetricPill label="Consumer Surplus" value={formatCompact(supplyDemand.consumerSurplus)} tone="teal" />
          <MetricPill label="Producer Surplus" value={formatCompact(supplyDemand.producerSurplus)} tone="amber" />
        </div>
      </div>
    );
  }

  if (sir) {
    const maxDay = sir.points[sir.points.length - 1]?.day ?? 120;
    const toX = (day: number) => MARGIN.left + (day / Math.max(1, maxDay)) * PLOT_W;
    const toY = (frac: number) => MARGIN.top + (1 - Math.max(0, Math.min(1, frac))) * PLOT_H;

    const sPath = buildSmoothPath(sir.points.map((p) => ({ x: toX(p.day), y: toY(p.s) })));
    const iPts = sir.points.map((p) => ({ x: toX(p.day), y: toY(p.i) }));
    const iPath = buildSmoothPath(iPts);
    const iFill = `${iPath} L${toX(maxDay).toFixed(2)},${toY(0).toFixed(2)} L${toX(0).toFixed(2)},${toY(0).toFixed(2)} Z`;
    const rPath = buildSmoothPath(sir.points.map((p) => ({ x: toX(p.day), y: toY(p.r) })));

    const peakX = toX(sir.peakDay);
    const peakY = toY(sir.peakInfected);
    const r0Tone = sir.r0 >= 2 ? "danger" : sir.r0 >= 1 ? "amber" : "teal";

    const hoverIdx = hoverRatio !== null ? Math.round(hoverRatio * (sir.points.length - 1)) : null;
    const hoverPt = hoverIdx !== null ? sir.points[hoverIdx] : null;

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#18181B]">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#52525B]" /> Susceptible (S)
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#D97706]" /> Infected (I)
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#0F766E]" /> Recovered (R)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`font-mono-num inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                r0Tone === "danger"
                  ? "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
                  : r0Tone === "amber"
                    ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                    : "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
              }`}
            >
              R₀ = {sir.r0.toFixed(2)}
            </span>
            {model.equationLabel && (
              <span className="font-mono-num hidden rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B] sm:inline">
                {model.equationLabel}
              </span>
            )}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full select-none"
            role="img"
            aria-label="SIR epidemic simulation curves"
          >
            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="#FFFFFF" />

            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => (
              <g key={`sy-${i}`}>
                <line
                  x1={MARGIN.left}
                  y1={toY(t)}
                  x2={MARGIN.left + PLOT_W}
                  y2={toY(t)}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 || i === 4 ? undefined : "3 3"}
                  strokeOpacity="0.8"
                />
                <text
                  x={MARGIN.left - 8}
                  y={toY(t) + 3.5}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {Math.round(t * 100)}%
                </text>
              </g>
            ))}

            {makeTicks(0, maxDay, 5).map((d, i) => (
              <g key={`sd-${i}`}>
                <line
                  x1={toX(d)}
                  y1={MARGIN.top}
                  x2={toX(d)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 || i === 4 ? undefined : "3 3"}
                  strokeOpacity="0.7"
                />
                <text
                  x={toX(d)}
                  y={MARGIN.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {Math.round(d)}
                </text>
              </g>
            ))}

            <path d={iFill} fill="#D97706" fillOpacity="0.1" />
            <path d={sPath} fill="none" stroke="#52525B" strokeWidth="2.1" strokeLinecap="round" />
            <path d={rPath} fill="none" stroke="#0F766E" strokeWidth="2.3" strokeLinecap="round" />
            <path d={iPath} fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />

            {/* Peak Infected marker */}
            <g>
              <line
                x1={peakX}
                y1={peakY}
                x2={peakX}
                y2={MARGIN.top + PLOT_H}
                stroke="#D97706"
                strokeDasharray="3 3"
                strokeOpacity="0.75"
              />
              <circle cx={peakX} cy={peakY} r="7" fill="#FDE68A" fillOpacity="0.65" />
              <circle cx={peakX} cy={peakY} r="4" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.6" />
              <text
                x={peakX > MARGIN.left + PLOT_W * 0.72 ? peakX - 10 : peakX + 10}
                y={Math.max(MARGIN.top + 12, peakY - 8)}
                textAnchor={peakX > MARGIN.left + PLOT_W * 0.72 ? "end" : "start"}
                fill="#92400E"
                fontSize="10"
                fontWeight="600"
                className="font-mono-num"
              >
                Peak {(sir.peakInfected * 100).toFixed(1)}% (d{sir.peakDay})
              </text>
            </g>

            {hoverPt && (
              <g>
                <line
                  x1={toX(hoverPt.day)}
                  y1={MARGIN.top}
                  x2={toX(hoverPt.day)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#71717A"
                  strokeDasharray="3 3"
                />
                <circle cx={toX(hoverPt.day)} cy={toY(hoverPt.s)} r="3.2" fill="#52525B" stroke="#FFFFFF" strokeWidth="1.4" />
                <circle cx={toX(hoverPt.day)} cy={toY(hoverPt.i)} r="3.5" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
                <circle cx={toX(hoverPt.day)} cy={toY(hoverPt.r)} r="3.2" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.4" />
              </g>
            )}

            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="#E4E4E7" />
            <text x={MARGIN.left + PLOT_W / 2} y={SVG_H - 9} textAnchor="middle" fill="#52525B" fontSize="11" fontWeight="500">
              Time (days)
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
              Population share
            </text>
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={PLOT_W}
              height={PLOT_H}
              fill="transparent"
              className="cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverRatio(null)}
            />
          </svg>

          {hoverPt && (
            <div
              className="pointer-events-none absolute top-3 z-10 rounded-lg border border-[#E4E4E7] bg-white/95 px-2.5 py-1.5 text-[11px] backdrop-blur-sm"
              style={
                (hoverRatio ?? 0) > 0.62
                  ? { right: `calc(${(1 - (toX(hoverPt.day) / SVG_W)) * 100}% + 10px)` }
                  : { left: `calc(${(toX(hoverPt.day) / SVG_W) * 100}% + 10px)` }
              }
            >
              <div className="font-mono-num text-[10px] text-[#52525B]">Day {hoverPt.day}</div>
              <div className="font-mono-num text-[#52525B]">S: {(hoverPt.s * 100).toFixed(1)}%</div>
              <div className="font-mono-num text-[#B45309]">I: {(hoverPt.i * 100).toFixed(1)}%</div>
              <div className="font-mono-num text-[#0F766E]">R: {(hoverPt.r * 100).toFixed(1)}%</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <MetricPill label="Basic R₀" value={sir.r0.toFixed(2)} tone={r0Tone} />
          <MetricPill label="Peak Infected" value={`${(sir.peakInfected * 100).toFixed(1)}%`} tone="amber" />
          <MetricPill label="Peak Day" value={`Day ${sir.peakDay}`} />
        </div>
      </div>
    );
  }

  if (queue) {
    const maxWait = Math.max(0.5, ...queue.series.map((p) => p.wait));
    const yMax = maxWait * 1.05;
    const toX = (rho: number) => MARGIN.left + Math.min(1, Math.max(0, rho)) * PLOT_W;
    const toY = (w: number) => MARGIN.top + (1 - Math.min(1, Math.max(0, w / yMax))) * PLOT_H;

    const curvePath = queue.series
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.rho).toFixed(2)},${toY(p.wait).toFixed(2)}`)
      .join(" ");
    const fillPath = `${curvePath} L${toX(0.96).toFixed(2)},${toY(0).toFixed(2)} L${toX(queue.series[0]?.rho ?? 0).toFixed(2)},${toY(0).toFixed(2)} Z`;

    const opRho = Math.min(0.98, queue.utilization);
    const opX = toX(opRho);
    const opY = toY(queue.avgWait);

    const statusTone = queue.unstable
      ? "danger"
      : queue.utilization >= 0.8
        ? "amber"
        : "teal";
    const statusText = queue.unstable
      ? `Saturated · ρ = ${(queue.utilization * 100).toFixed(0)}% (queue grows ∞)`
      : queue.utilization >= 0.8
        ? `High utilization · ${(queue.utilization * 100).toFixed(0)}%`
        : `Stable · ${(queue.utilization * 100).toFixed(0)}% utilized`;

    const hoverIdx = hoverRatio !== null ? Math.round(hoverRatio * (queue.series.length - 1)) : null;
    const hoverPt = hoverIdx !== null ? queue.series[hoverIdx] : null;

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`font-mono-num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              statusTone === "danger"
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
                : statusTone === "amber"
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                  : "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  statusTone === "danger"
                    ? "#DC2626"
                    : statusTone === "amber"
                      ? "#D97706"
                      : "#0F766E",
              }}
            />
            {statusText}
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>

        <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full select-none"
            role="img"
            aria-label="M/M/1 queue wait time versus utilization curve"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} />
              </clipPath>
            </defs>
            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="#FFFFFF" />

            {/* Subtle danger zone band above 85% utilization */}
            <rect
              x={toX(0.85)}
              y={MARGIN.top}
              width={toX(1) - toX(0.85)}
              height={PLOT_H}
              fill="#DC2626"
              fillOpacity="0.06"
            />
            <line
              x1={toX(0.85)}
              y1={MARGIN.top}
              x2={toX(0.85)}
              y2={MARGIN.top + PLOT_H}
              stroke="#DC2626"
              strokeOpacity="0.3"
              strokeDasharray="4 3"
            />

            {makeTicks(0, yMax, 5).map((t, i) => (
              <g key={`wy-${i}`}>
                <line
                  x1={MARGIN.left}
                  y1={toY(t)}
                  x2={MARGIN.left + PLOT_W}
                  y2={toY(t)}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                  strokeOpacity="0.8"
                />
                <text
                  x={MARGIN.left - 8}
                  y={toY(t) + 3.5}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {t.toFixed(2)}
                </text>
              </g>
            ))}

            {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
              <g key={`rx-${i}`}>
                <line
                  x1={toX(r)}
                  y1={MARGIN.top}
                  x2={toX(r)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 || i === 4 ? undefined : "3 3"}
                  strokeOpacity="0.7"
                />
                <text
                  x={toX(r)}
                  y={MARGIN.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {Math.round(r * 100)}%
                </text>
              </g>
            ))}

            <g clipPath={`url(#${clipId})`}>
              <path d={fillPath} fill={queue.unstable ? "#DC2626" : "#0F766E"} fillOpacity="0.1" />
              <path
                d={curvePath}
                fill="none"
                stroke={queue.unstable ? "#DC2626" : "#0F766E"}
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              {/* Operating point crosshair */}
              <line
                x1={opX}
                y1={opY}
                x2={opX}
                y2={MARGIN.top + PLOT_H}
                stroke={statusTone === "danger" ? "#DC2626" : statusTone === "amber" ? "#D97706" : "#0F766E"}
                strokeDasharray="3 3"
              />
              <circle
                cx={opX}
                cy={opY}
                r="7"
                fill={statusTone === "danger" ? "#FECACA" : statusTone === "amber" ? "#FDE68A" : "#99F6E4"}
                fillOpacity="0.65"
              />
              <circle
                cx={opX}
                cy={opY}
                r="4.2"
                fill={statusTone === "danger" ? "#DC2626" : statusTone === "amber" ? "#D97706" : "#0F766E"}
                stroke="#FFFFFF"
                strokeWidth="1.7"
              />

              {hoverPt && (
                <g>
                  <line
                    x1={toX(hoverPt.rho)}
                    y1={MARGIN.top}
                    x2={toX(hoverPt.rho)}
                    y2={MARGIN.top + PLOT_H}
                    stroke="#71717A"
                    strokeDasharray="3 3"
                  />
                  <circle cx={toX(hoverPt.rho)} cy={toY(hoverPt.wait)} r="3.4" fill="#18181B" stroke="#FFFFFF" strokeWidth="1.4" />
                </g>
              )}
            </g>

            {queue.unstable && (
              <text
                x={toX(0.97) - 6}
                y={MARGIN.top + 18}
                textAnchor="end"
                fill="#DC2626"
                fontSize="10"
                fontWeight="600"
                className="font-mono-num"
              >
                Wq → ∞
              </text>
            )}

            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="#E4E4E7" />
            <text x={MARGIN.left + PLOT_W / 2} y={SVG_H - 9} textAnchor="middle" fill="#52525B" fontSize="11" fontWeight="500">
              Utilization ρ = λ / μ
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
              Avg wait time (Wq)
            </text>
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={PLOT_W}
              height={PLOT_H}
              fill="transparent"
              className="cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverRatio(null)}
            />
          </svg>

          {hoverPt && (
            <div
              className="pointer-events-none absolute top-3 z-10 rounded-lg border border-[#E4E4E7] bg-white/95 px-2.5 py-1.5 text-[11px] backdrop-blur-sm"
              style={
                hoverPt.rho > 0.62
                  ? { right: `calc(${(1 - (toX(hoverPt.rho) / SVG_W)) * 100}% + 10px)` }
                  : { left: `calc(${(toX(hoverPt.rho) / SVG_W) * 100}% + 10px)` }
              }
            >
              <div className="font-mono-num text-[10px] text-[#52525B]">
                ρ = {(hoverPt.rho * 100).toFixed(0)}%
              </div>
              <div className="font-mono-num font-medium text-[#18181B]">
                Wq = {hoverPt.wait.toFixed(3)}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MetricPill label="Utilization ρ" value={`${(queue.utilization * 100).toFixed(1)}%`} tone={statusTone} />
          <MetricPill
            label="Avg Wait (Wq)"
            value={queue.unstable ? "∞" : queue.avgWait.toFixed(3)}
            tone={queue.unstable ? "danger" : "neutral"}
          />
          <MetricPill
            label="Queue Len (Lq)"
            value={queue.unstable ? "∞" : queue.avgQueueLen.toFixed(2)}
            tone={queue.unstable ? "danger" : "neutral"}
          />
          <MetricPill
            label="System Time (W)"
            value={queue.unstable ? "∞" : queue.avgSystemTime.toFixed(3)}
            tone={queue.unstable ? "danger" : "neutral"}
          />
        </div>
      </div>
    );
  }

  if (compound) {
    const allVals = compound.points.flatMap((p) => [p.value, p.simpleValue]);
    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(compound.principal * 1.1, ...allVals) * 1.06;
    const spanY = Math.max(1, maxVal - minVal);
    const maxYear = compound.points[compound.points.length - 1]?.year ?? compound.years;

    const toX = (yr: number) => MARGIN.left + (yr / Math.max(1, maxYear)) * PLOT_W;
    const toY = (v: number) => MARGIN.top + (1 - (v - minVal) / spanY) * PLOT_H;

    const compPath = buildSmoothPath(compound.points.map((p) => ({ x: toX(p.year), y: toY(p.value) })));
    const simpPath = compound.points
      .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.year).toFixed(2)},${toY(p.simpleValue).toFixed(2)}`)
      .join(" ");

    const gapTop = compound.points.map(
      (p, i) => `${i === 0 ? "M" : "L"}${toX(p.year).toFixed(2)},${toY(p.value).toFixed(2)}`,
    );
    const gapBot = [...compound.points]
      .reverse()
      .map((p) => `L${toX(p.year).toFixed(2)},${toY(p.simpleValue).toFixed(2)}`);
    const gapPath = `${gapTop.join(" ")} ${gapBot.join(" ")} Z`;

    const bonus = compound.finalValue - compound.simpleFinal;
    const multiplier = compound.principal > 0 ? compound.finalValue / compound.principal : 1;

    const hoverIdx =
      hoverRatio !== null ? Math.round(hoverRatio * (compound.points.length - 1)) : null;
    const hoverPt = hoverIdx !== null ? compound.points[hoverIdx] : null;

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#18181B]">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="h-0.5 w-4 rounded bg-[#0F766E]" /> Compound
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <svg width="16" height="6" aria-hidden="true">
                <line x1="0" y1="3" x2="16" y2="3" stroke="#D97706" strokeWidth="2" strokeDasharray="4 3" />
              </svg>
              Simple
            </span>
            <span className="flex items-center gap-1.5 text-[#52525B]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0F766E]/15 ring-1 ring-[#0F766E]/30" />
              Compounding gap
            </span>
          </div>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>

        <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full select-none"
            role="img"
            aria-label="Compound versus simple growth comparison"
          >
            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="#FFFFFF" />

            {makeTicks(minVal, maxVal, 5).map((t, i) => (
              <g key={`cy-${i}`}>
                <line
                  x1={MARGIN.left}
                  y1={toY(t)}
                  x2={MARGIN.left + PLOT_W}
                  y2={toY(t)}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
                  strokeOpacity="0.8"
                />
                <text
                  x={MARGIN.left - 8}
                  y={toY(t) + 3.5}
                  textAnchor="end"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {t < 0 ? `-$${formatCompact(-t)}` : `$${formatCompact(t)}`}
                </text>
              </g>
            ))}

            {makeTicks(0, maxYear, 5).map((yr, i) => (
              <g key={`cx-${i}`}>
                <line
                  x1={toX(yr)}
                  y1={MARGIN.top}
                  x2={toX(yr)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#E4E4E7"
                  strokeDasharray={i === 0 || i === 4 ? undefined : "3 3"}
                  strokeOpacity="0.7"
                />
                <text
                  x={toX(yr)}
                  y={MARGIN.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="#52525B"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {Math.round(yr)}y
                </text>
              </g>
            ))}

            <path d={gapPath} fill={bonus >= 0 ? "#0F766E" : "#D97706"} fillOpacity="0.13" />
            <path d={simpPath} fill="none" stroke="#D97706" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
            <path d={compPath} fill="none" stroke="#0F766E" strokeWidth="2.5" strokeLinecap="round" />

            {/* Final endpoint dots */}
            <circle cx={toX(maxYear)} cy={toY(compound.simpleFinal)} r="3.8" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx={toX(maxYear)} cy={toY(compound.finalValue)} r="4.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.7" />

            {hoverPt && (
              <g>
                <line
                  x1={toX(hoverPt.year)}
                  y1={MARGIN.top}
                  x2={toX(hoverPt.year)}
                  y2={MARGIN.top + PLOT_H}
                  stroke="#71717A"
                  strokeDasharray="3 3"
                />
                <circle cx={toX(hoverPt.year)} cy={toY(hoverPt.value)} r="3.8" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.5" />
                <circle cx={toX(hoverPt.year)} cy={toY(hoverPt.simpleValue)} r="3.4" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
              </g>
            )}

            <rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} fill="none" stroke="#E4E4E7" />
            <text x={MARGIN.left + PLOT_W / 2} y={SVG_H - 9} textAnchor="middle" fill="#52525B" fontSize="11" fontWeight="500">
              Years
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
              Portfolio value
            </text>
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={PLOT_W}
              height={PLOT_H}
              fill="transparent"
              className="cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverRatio(null)}
            />
          </svg>

          {hoverPt && (
            <div
              className="pointer-events-none absolute top-3 z-10 rounded-lg border border-[#E4E4E7] bg-white/95 px-2.5 py-1.5 text-[11px] backdrop-blur-sm"
              style={
                (hoverRatio ?? 0) > 0.6
                  ? { right: `calc(${(1 - (toX(hoverPt.year) / SVG_W)) * 100}% + 10px)` }
                  : { left: `calc(${(toX(hoverPt.year) / SVG_W) * 100}% + 10px)` }
              }
            >
              <div className="font-mono-num text-[10px] text-[#52525B]">Year {hoverPt.year}</div>
              <div className="font-mono-num text-[#0F766E]">Compound: {formatCurrency(hoverPt.value)}</div>
              <div className="font-mono-num text-[#B45309]">Simple: {formatCurrency(hoverPt.simpleValue)}</div>
              <div className="font-mono-num border-t border-[#E4E4E7] pt-0.5 text-[#18181B]">
                Gap: {formatCurrency(hoverPt.value - hoverPt.simpleValue)}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MetricPill label="Compound Final" value={formatCurrency(compound.finalValue)} tone="teal" />
          <MetricPill label="Simple Final" value={formatCurrency(compound.simpleFinal)} tone="amber" />
          <MetricPill label="Gap Bonus" value={formatCurrency(bonus)} />
          <MetricPill label="Multiplier" value={`${multiplier.toFixed(2)}×`} />
        </div>
      </div>
    );
  }

  return null;
}
