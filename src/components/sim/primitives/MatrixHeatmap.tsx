"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import {
  runAttentionSoftmax,
  runConv2d,
  runCosineSimilarity,
} from "@/lib/engines/matrix";
import type { MatrixHeatmapModelSchema } from "@/lib/schemas/simulation";

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

type MatrixHeatmapModel = z.infer<typeof MatrixHeatmapModelSchema>;
type AttentionModel = Extract<MatrixHeatmapModel, { engine: "attention_softmax" }>;
type Conv2dModel = Extract<MatrixHeatmapModel, { engine: "conv2d" }>;
type CosineModel = Extract<MatrixHeatmapModel, { engine: "cosine_similarity" }>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mixHex(a: [number, number, number], b: [number, number, number], t: number): string {
  const k = clamp(t, 0, 1);
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

// White (#FFFFFF) -> Soft Teal (#CCFBF1) -> Deep Teal (#0F766E)
function tealScale(weight: number): string {
  const w = clamp(weight, 0, 1);
  if (w < 0.35) {
    return mixHex([255, 255, 255], [204, 251, 241], w / 0.35);
  }
  return mixHex([204, 251, 241], [15, 118, 110], (w - 0.35) / 0.65);
}

// Diverging paper-editorial scale: Amber (#D97706) <- White (#FFFFFF) -> Teal (#0F766E)
function divergingScale(norm: number): string {
  const v = clamp(norm, -1, 1);
  if (v >= 0) {
    if (v < 0.4) return mixHex([255, 255, 255], [204, 251, 241], v / 0.4);
    return mixHex([204, 251, 241], [15, 118, 110], (v - 0.4) / 0.6);
  }
  const a = -v;
  if (a < 0.4) return mixHex([255, 255, 255], [254, 243, 199], a / 0.4);
  return mixHex([254, 243, 199], [217, 119, 6], (a - 0.4) / 0.6);
}

function useEmitMetrics(
  onMetricChange: ((metrics: Record<string, number>) => void) | undefined,
  metrics: Record<string, number>,
) {
  const cbRef = useRef(onMetricChange);
  useEffect(() => {
    cbRef.current = onMetricChange;
  }, [onMetricChange]);

  const serialized = useMemo(() => JSON.stringify(metrics), [metrics]);
  const lastRef = useRef<string>("");

  useEffect(() => {
    if (serialized === lastRef.current) return;
    lastRef.current = serialized;
    cbRef.current?.(JSON.parse(serialized) as Record<string, number>);
  }, [serialized]);
}

function AttentionSoftmaxView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<AttentionModel>) {
  const rawTemp = values[model.temperatureParam] ?? values.temperature ?? 1;
  const temperature = clamp(Number.isFinite(rawTemp) ? rawTemp : 1, 0.05, 20);

  const paramFocus =
    model.focusParam && Number.isFinite(values[model.focusParam])
      ? clamp(Math.round(values[model.focusParam]), 0, Math.max(0, model.tokens.length - 1))
      : 0;

  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [pinnedRow, setPinnedRow] = useState<number | null>(null);

  const activeRow = clamp(
    hoveredRow ?? pinnedRow ?? paramFocus,
    0,
    Math.max(0, model.tokens.length - 1),
  );

  const weights = useMemo(
    () => runAttentionSoftmax(model.baseScores, temperature),
    [model.baseScores, temperature],
  );

  const metrics = useMemo(() => {
    let maxWeight = 0;
    let entropySum = 0;
    for (const row of weights) {
      let h = 0;
      for (const p of row) {
        if (p > maxWeight) maxWeight = p;
        if (p > 1e-12) h -= p * Math.log(p);
      }
      entropySum += h;
    }
    const entropy = weights.length > 0 ? entropySum / weights.length : 0;
    return {
      maxWeight: Number(maxWeight.toFixed(4)),
      entropy: Number(entropy.toFixed(4)),
    };
  }, [weights]);

  useEmitMetrics(onMetricChange, metrics);

  const n = model.tokens.length;
  const activeWeights = weights[activeRow] ?? [];
  const activeTopIdx = activeWeights.reduce(
    (best, val, idx, arr) => (val > (arr[best] ?? -Infinity) ? idx : best),
    0,
  );
  const rowSum = activeWeights.reduce((a, b) => a + b, 0);

  // Arc diagram geometry
  const svgW = 640;
  const svgH = 128;
  const padX = 52;
  const baselineY = 98;
  const tokenX = (idx: number) =>
    n <= 1 ? svgW / 2 : padX + (idx / (n - 1)) * (svgW - padX * 2);

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            Attention Weights
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            T{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {temperature.toFixed(2)}
            </strong>
          </span>
          <span>
            max{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {metrics.maxWeight.toFixed(2)}
            </strong>
          </span>
          <span>
            H{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {metrics.entropy.toFixed(2)}
            </strong>
          </span>
        </div>
      </div>

      {/* Smooth curved attention arcs */}
      <div className="rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] px-2 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-[112px] w-full overflow-visible sm:h-[124px]"
          role="img"
          aria-label="Attention arcs from selected query token"
        >
          {/* Baseline hairline */}
          <line
            x1={padX - 18}
            y1={baselineY}
            x2={svgW - padX + 18}
            y2={baselineY}
            stroke="#E4E4E7"
            strokeWidth={1}
          />

          {/* Arcs from activeRow to every key token */}
          {model.tokens.map((_, j) => {
            const w = activeWeights[j] ?? 0;
            const x1 = tokenX(activeRow);
            const x2 = tokenX(j);
            const dist = Math.abs(x2 - x1);
            const strokeWidth = 0.75 + w * 4.5;
            const opacity = w < 0.02 ? 0.14 : 0.22 + w * 0.78;
            const isHighlighted = hoveredCol === j || (hoveredCol === null && j === activeTopIdx);

            if (activeRow === j) {
              // Subtle self-attention loop
              const loopH = 26 + w * 32;
              const d = `M ${x1 - 7} ${baselineY - 6} C ${x1 - 24} ${baselineY - loopH - 12}, ${x1 + 24} ${baselineY - loopH - 12}, ${x1 + 7} ${baselineY - 6}`;
              return (
                <g key={j}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isHighlighted ? "#D97706" : "#0F766E"}
                    strokeWidth={strokeWidth}
                    strokeOpacity={opacity}
                    strokeLinecap="round"
                  />
                  {w >= 0.1 && (
                    <text
                      x={x1}
                      y={baselineY - loopH - 6}
                      textAnchor="middle"
                      className="font-mono-num fill-[#0F766E] text-[10px]"
                    >
                      {w.toFixed(2)}
                    </text>
                  )}
                </g>
              );
            }

            const midX = (x1 + x2) / 2;
            const archH = Math.min(82, 20 + dist * 0.16 + w * 18);
            const d = `M ${x1} ${baselineY - 6} Q ${midX} ${baselineY - archH - 14} ${x2} ${baselineY - 6}`;
            const labelY = baselineY - (archH + 14) * 0.5 - 8;

            return (
              <g key={j}>
                <path
                  d={d}
                  fill="none"
                  stroke={isHighlighted ? "#D97706" : "#0F766E"}
                  strokeWidth={strokeWidth}
                  strokeOpacity={opacity}
                  strokeLinecap="round"
                />
                {(w >= 0.12 || hoveredCol === j) && (
                  <text
                    x={midX}
                    y={Math.max(12, labelY)}
                    textAnchor="middle"
                    className={`font-mono-num text-[10px] ${
                      isHighlighted ? "fill-[#B45309] font-medium" : "fill-[#0F766E]"
                    }`}
                  >
                    {w.toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Token dots & labels */}
          {model.tokens.map((tok, idx) => {
            const cx = tokenX(idx);
            const isQuery = idx === activeRow;
            const w = activeWeights[idx] ?? 0;
            const isFocusedKey = hoveredCol === idx;
            return (
              <g
                key={`${tok}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredRow(idx)}
                onMouseLeave={() => setHoveredRow(null)}
                onClick={() => setPinnedRow((prev) => (prev === idx ? null : idx))}
              >
                <circle
                  cx={cx}
                  cy={baselineY}
                  r={isQuery ? 6.5 : 4 + w * 2.5}
                  fill={isQuery ? "#D97706" : isFocusedKey ? "#0F766E" : tealScale(Math.min(1, w * 1.15))}
                  stroke={isQuery ? "#B45309" : "#0F766E"}
                  strokeWidth={isQuery ? 1.5 : 1}
                />
                <text
                  x={cx}
                  y={baselineY + 19}
                  textAnchor="middle"
                  className={`text-[11px] ${
                    isQuery
                      ? "fill-[#18181B] font-semibold"
                      : isFocusedKey
                        ? "fill-[#0F766E] font-medium"
                        : "fill-[#52525B]"
                  }`}
                >
                  {tok.length > 9 ? `${tok.slice(0, 8)}…` : tok}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Heatmap matrix */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-separate border-spacing-[3px] text-center">
          <thead>
            <tr>
              <th className="w-[76px] pb-1 pr-1 text-right text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
                Q \ K
              </th>
              {model.tokens.map((tok, c) => (
                <th
                  key={`h-${tok}-${c}`}
                  className={`pb-1 text-[11px] font-medium transition-colors ${
                    hoveredCol === c ? "text-[#0F766E]" : "text-[#52525B]"
                  }`}
                  title={tok}
                >
                  <span className="inline-block max-w-[64px] truncate">{tok}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.tokens.map((rowTok, r) => {
              const isRowActive = r === activeRow;
              const row = weights[r] ?? [];
              return (
                <tr
                  key={`r-${rowTok}-${r}`}
                  onMouseEnter={() => setHoveredRow(r)}
                  onMouseLeave={() => {
                    setHoveredRow(null);
                    setHoveredCol(null);
                  }}
                >
                  <th
                    className={`cursor-pointer rounded-md pr-2 text-right text-[11px] transition-colors ${
                      isRowActive
                        ? "font-semibold text-[#18181B]"
                        : "font-normal text-[#52525B] hover:text-[#18181B]"
                    }`}
                    onClick={() => setPinnedRow((prev) => (prev === r ? null : r))}
                    title={rowTok}
                  >
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 ${
                        isRowActive ? "bg-[#FEF3C7] text-[#92400E]" : ""
                      }`}
                    >
                      {rowTok.length > 10 ? `${rowTok.slice(0, 9)}…` : rowTok}
                    </span>
                  </th>
                  {model.tokens.map((colTok, c) => {
                    const w = row[c] ?? 0;
                    const isDark = w > 0.52;
                    const isCellHover = hoveredRow === r && hoveredCol === c;
                    return (
                      <td
                        key={`c-${r}-${c}`}
                        onMouseEnter={() => setHoveredCol(c)}
                        onClick={() => setPinnedRow((prev) => (prev === r ? null : r))}
                        className={`font-mono-num cursor-pointer rounded-md border px-1.5 py-2 text-[11px] transition-all ${
                          isCellHover
                            ? "border-[#D97706] ring-1 ring-[#D97706]"
                            : isRowActive
                              ? "border-[#0F766E]/35"
                              : "border-[#E4E4E7]"
                        }`}
                        style={{
                          backgroundColor: tealScale(w),
                          color: isDark ? "#FFFFFF" : "#18181B",
                        }}
                        title={`${rowTok} → ${colTok}: ${w.toFixed(4)}`}
                      >
                        {w.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Subtle footer summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-2 text-[11px] text-[#52525B]">
        <span>
          Hover or click a token row · peak:{" "}
          <strong className="font-medium text-[#18181B]">
            “{model.tokens[activeRow]}” → “{model.tokens[activeTopIdx]}”
          </strong>{" "}
          <span className="font-mono-num text-[#0F766E]">
            ({(activeWeights[activeTopIdx] ?? 0).toFixed(2)})
          </span>
        </span>
        <span className="font-mono-num">
          Σ row = {rowSum.toFixed(2)}
          {pinnedRow !== null ? " · pinned" : ""}
        </span>
      </div>
    </div>
  );
}

function Conv2dView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<Conv2dModel>) {
  const rawGain = values[model.gainParam] ?? values.gain ?? 1;
  const gain = Number.isFinite(rawGain) ? rawGain : 1;

  const rawOut = useMemo(
    () => runConv2d(model.grid, model.kernel),
    [model.grid, model.kernel],
  );
  const scaledOut = useMemo(
    () => rawOut.map((row) => row.map((v) => v * gain)),
    [rawOut, gain],
  );

  const metrics = useMemo(() => {
    let maxActivation = -Infinity;
    for (const row of scaledOut) {
      for (const v of row) {
        if (v > maxActivation) maxActivation = v;
      }
    }
    if (!Number.isFinite(maxActivation)) maxActivation = 0;
    return { maxActivation: Number(maxActivation.toFixed(4)) };
  }, [scaledOut]);

  useEmitMetrics(onMetricChange, metrics);

  const kRows = model.kernel.length;
  const kCols = model.kernel[0]?.length ?? 0;
  const outRows = scaledOut.length;
  const outCols = scaledOut[0]?.length ?? 0;

  const [hoveredOut, setHoveredOut] = useState<[number, number] | null>(null);
  const [pinnedOut, setPinnedOut] = useState<[number, number] | null>(null);

  const activeOut: [number, number] | null =
    outRows > 0 && outCols > 0
      ? [
          clamp((hoveredOut ?? pinnedOut ?? [0, 0])[0], 0, outRows - 1),
          clamp((hoveredOut ?? pinnedOut ?? [0, 0])[1], 0, outCols - 1),
        ]
      : null;

  const gridMax = useMemo(() => {
    let m = 0.001;
    for (const r of model.grid) for (const v of r) m = Math.max(m, Math.abs(v));
    return m;
  }, [model.grid]);

  const kernelMax = useMemo(() => {
    let m = 0.001;
    for (const r of model.kernel) for (const v of r) m = Math.max(m, Math.abs(v * gain));
    return m;
  }, [model.kernel, gain]);

  const outMax = useMemo(() => {
    let m = 0.001;
    for (const r of scaledOut) for (const v of r) m = Math.max(m, Math.abs(v));
    return m;
  }, [scaledOut]);

  const inPatch = (r: number, c: number) => {
    if (!activeOut) return false;
    return (
      r >= activeOut[0] &&
      r < activeOut[0] + kRows &&
      c >= activeOut[1] &&
      c < activeOut[1] + kCols
    );
  };

  const activeValue =
    activeOut ? (scaledOut[activeOut[0]]?.[activeOut[1]] ?? 0) : 0;

  return (
    <div className="flex h-full w-full flex-col gap-4 rounded-xl border border-[#E4E4E7] bg-white p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            2D Convolution
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            gain{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {gain.toFixed(2)}×
            </strong>
          </span>
          <span>
            max out{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {metrics.maxActivation.toFixed(2)}
            </strong>
          </span>
        </div>
      </div>

      {/* Input x Kernel -> Output stage */}
      <div className="flex min-h-0 flex-1 flex-wrap items-center justify-center gap-4 overflow-auto rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] p-4 sm:gap-5">
        {/* Input grid */}
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
            Input ({model.grid.length}×{model.grid[0]?.length ?? 0})
          </span>
          <div className="flex flex-col gap-[3px]">
            {model.grid.map((row, r) => (
              <div key={`in-r-${r}`} className="flex items-center gap-[3px]">
                {model.rowLabels?.[r] && (
                  <span className="w-7 pr-1 text-right text-[10px] text-[#52525B]">
                    {model.rowLabels[r]}
                  </span>
                )}
                {row.map((val, c) => {
                  const highlighted = inPatch(r, c);
                  const norm = val / gridMax;
                  const dark = Math.abs(norm) > 0.72;
                  return (
                    <div
                      key={`in-${r}-${c}`}
                      className={`font-mono-num flex h-9 w-9 items-center justify-center rounded-md border text-[11px] transition-all sm:h-10 sm:w-10 ${
                        highlighted
                          ? "border-[#D97706] ring-1 ring-[#D97706]"
                          : "border-[#E4E4E7]"
                      }`}
                      style={{
                        backgroundColor: highlighted
                          ? mixHex([254, 243, 199], [251, 191, 36], Math.max(0, norm) * 0.45)
                          : divergingScale(norm * 0.7),
                        color: !highlighted && dark && norm > 0 ? "#FFFFFF" : "#18181B",
                      }}
                    >
                      {val.toFixed(1)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <span className="font-mono-num text-lg text-[#52525B]" aria-hidden="true">
          ∗
        </span>

        {/* Kernel */}
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
            Kernel ({kRows}×{kCols})
          </span>
          <div className="flex flex-col gap-[3px] rounded-lg border border-dashed border-[#D97706]/60 bg-white p-1.5">
            {model.kernel.map((row, kr) => (
              <div key={`k-r-${kr}`} className="flex items-center gap-[3px]">
                {row.map((val, kc) => {
                  const scaled = val * gain;
                  const norm = scaled / kernelMax;
                  const dark = Math.abs(norm) > 0.76 && norm > 0;
                  return (
                    <div
                      key={`k-${kr}-${kc}`}
                      className="font-mono-num flex h-9 w-10 items-center justify-center rounded-md border border-[#E4E4E7] text-[11px] sm:h-10 sm:w-11"
                      style={{
                        backgroundColor: divergingScale(norm * 0.85),
                        color: dark ? "#FFFFFF" : "#18181B",
                      }}
                    >
                      {scaled.toFixed(1)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <span className="font-mono-num text-lg text-[#52525B]" aria-hidden="true">
          →
        </span>

        {/* Output feature map */}
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
            Feature Map ({outRows}×{outCols})
          </span>
          <div className="flex flex-col gap-[3px]">
            {scaledOut.map((row, or) => (
              <div key={`out-r-${or}`} className="flex items-center gap-[3px]">
                {row.map((val, oc) => {
                  const norm = val / outMax;
                  const isActive =
                    activeOut !== null && activeOut[0] === or && activeOut[1] === oc;
                  const dark = norm > 0.65;
                  return (
                    <button
                      type="button"
                      key={`out-${or}-${oc}`}
                      onMouseEnter={() => setHoveredOut([or, oc])}
                      onMouseLeave={() => setHoveredOut(null)}
                      onClick={() =>
                        setPinnedOut((prev) =>
                          prev && prev[0] === or && prev[1] === oc ? null : [or, oc],
                        )
                      }
                      className={`font-mono-num flex h-10 w-11 cursor-pointer items-center justify-center rounded-md border text-[11px] transition-all sm:h-11 sm:w-12 ${
                        isActive
                          ? "border-[#D97706] ring-2 ring-[#D97706]/60"
                          : "border-[#E4E4E7] hover:border-[#0F766E]"
                      }`}
                      style={{
                        backgroundColor: divergingScale(norm),
                        color: dark ? "#FFFFFF" : "#18181B",
                      }}
                    >
                      {val.toFixed(1)}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer readout + minimal legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-2 text-[11px] text-[#52525B]">
        <span>
          {activeOut ? (
            <>
              Hover output cells · patch{" "}
              <span className="font-mono-num text-[#18181B]">
                ({activeOut[0]}, {activeOut[1]})
              </span>{" "}
              → activation{" "}
              <strong className="font-mono-num text-[#0F766E]">
                {activeValue.toFixed(2)}
              </strong>
            </>
          ) : (
            "Kernel exceeds input dimensions."
          )}
        </span>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>−</span>
          <span
            className="inline-block h-2 w-16 rounded-full border border-[#E4E4E7]"
            style={{
              background:
                "linear-gradient(90deg, #D97706 0%, #FFFFFF 50%, #0F766E 100%)",
            }}
          />
          <span>+</span>
        </div>
      </div>
    </div>
  );
}

function CosineSimilarityView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<CosineModel>) {
  const rawSharpness = values[model.scaleParam] ?? values.sharpness ?? 1;
  const sharpness = clamp(Number.isFinite(rawSharpness) ? rawSharpness : 1, 0.2, 8);

  const rawSim = useMemo(
    () => runCosineSimilarity(model.vectors),
    [model.vectors],
  );

  const scaledSim = useMemo(
    () =>
      rawSim.map((row) =>
        row.map((s) => Math.sign(s) * Math.pow(Math.abs(s), sharpness)),
      ),
    [rawSim, sharpness],
  );

  const metrics = useMemo(() => {
    const n = scaledSim.length;
    if (n <= 1) return { avgSim: 1 };
    let sum = 0;
    let count = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j) {
          sum += scaledSim[i]?.[j] ?? 0;
          count += 1;
        }
      }
    }
    return { avgSim: Number((count > 0 ? sum / count : 0).toFixed(4)) };
  }, [scaledSim]);

  useEmitMetrics(onMetricChange, metrics);

  const [hovered, setHovered] = useState<[number, number] | null>(null);
  const [pinned, setPinned] = useState<[number, number] | null>(null);

  const n = model.labels.length;
  const fallbackPair: [number, number] = n >= 2 ? [0, 1] : [0, 0];
  const activePair = hovered ?? pinned ?? fallbackPair;
  const rawPairVal = rawSim[activePair[0]]?.[activePair[1]] ?? 0;
  const scaledPairVal = scaledSim[activePair[0]]?.[activePair[1]] ?? 0;
  const angleDeg = (Math.acos(clamp(rawPairVal, -1, 1)) * 180) / Math.PI;

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            Cosine Similarity
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            p{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {sharpness.toFixed(2)}
            </strong>
          </span>
          <span>
            avg{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {metrics.avgSim.toFixed(2)}
            </strong>
          </span>
        </div>
      </div>

      {/* Similarity Matrix */}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] p-3">
        <table className="mx-auto w-full max-w-[540px] border-separate border-spacing-[3px] text-center">
          <thead>
            <tr>
              <th className="w-[82px]" />
              {model.labels.map((label, c) => (
                <th
                  key={`cs-h-${label}-${c}`}
                  className={`pb-1 text-[11px] font-medium transition-colors ${
                    activePair[1] === c ? "text-[#0F766E]" : "text-[#52525B]"
                  }`}
                  title={label}
                >
                  <span className="inline-block max-w-[66px] truncate">{label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.labels.map((rowLabel, r) => (
              <tr key={`cs-r-${rowLabel}-${r}`}>
                <th
                  className={`pr-2 text-right text-[11px] transition-colors ${
                    activePair[0] === r
                      ? "font-semibold text-[#18181B]"
                      : "font-normal text-[#52525B]"
                  }`}
                  title={rowLabel}
                >
                  <span className="inline-block max-w-[78px] truncate">{rowLabel}</span>
                </th>
                {model.labels.map((colLabel, c) => {
                  const val = scaledSim[r]?.[c] ?? 0;
                  const isDiag = r === c;
                  const isActive = activePair[0] === r && activePair[1] === c;
                  const dark = val > 0.6;
                  return (
                    <td
                      key={`cs-c-${r}-${c}`}
                      onMouseEnter={() => setHovered([r, c])}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() =>
                        setPinned((prev) =>
                          prev && prev[0] === r && prev[1] === c ? null : [r, c],
                        )
                      }
                      className={`font-mono-num cursor-pointer rounded-md border px-1.5 py-2.5 text-[11px] transition-all ${
                        isActive
                          ? "border-[#D97706] ring-1 ring-[#D97706]"
                          : "border-[#E4E4E7]"
                      } ${isDiag ? "opacity-75" : ""}`}
                      style={{
                        backgroundColor: divergingScale(val),
                        color: dark ? "#FFFFFF" : "#18181B",
                      }}
                      title={`${rowLabel} ↔ ${colLabel}: cos=${(rawSim[r]?.[c] ?? 0).toFixed(3)}`}
                    >
                      {val.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Angle strip for active pair */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-2 text-[11px] text-[#52525B]">
        <div className="flex items-center gap-3">
          <svg
            width="52"
            height="32"
            viewBox="0 0 52 32"
            aria-hidden="true"
            className="shrink-0"
          >
            {/* Base vector */}
            <line x1="8" y1="26" x2="46" y2="26" stroke="#18181B" strokeWidth="1.5" strokeLinecap="round" />
            {/* Second vector rotated by angle */}
            {(() => {
              const rad = (angleDeg * Math.PI) / 180;
              const x2 = 8 + Math.cos(rad) * 24;
              const y2 = 26 - Math.sin(rad) * 22;
              return (
                <>
                  <line x1="8" y1="26" x2={x2} y2={y2} stroke="#0F766E" strokeWidth="1.75" strokeLinecap="round" />
                  <circle cx={x2} cy={y2} r="2" fill="#0F766E" />
                  <path
                    d={`M 20 26 A 12 12 0 0 0 ${8 + Math.cos(rad) * 12} ${26 - Math.sin(rad) * 11}`}
                    fill="none"
                    stroke="#D97706"
                    strokeWidth="1.2"
                  />
                </>
              );
            })()}
          </svg>
          <div>
            <span className="font-medium text-[#18181B]">
              {model.labels[activePair[0]]} ↔ {model.labels[activePair[1]]}
            </span>
            <span className="font-mono-num ml-2 text-[#52525B]">
              θ = {angleDeg.toFixed(1)}° · cos = {rawPairVal.toFixed(2)}
              {Math.abs(sharpness - 1) > 0.01 ? ` · scaled = ${scaledPairVal.toFixed(2)}` : ""}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>−1</span>
          <span
            className="inline-block h-2 w-16 rounded-full border border-[#E4E4E7]"
            style={{
              background:
                "linear-gradient(90deg, #D97706 0%, #FFFFFF 50%, #0F766E 100%)",
            }}
          />
          <span>+1</span>
        </div>
      </div>
    </div>
  );
}

export function MatrixHeatmap({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<MatrixHeatmapModel>) {
  if (model.engine === "attention_softmax") {
    return (
      <AttentionSoftmaxView
        model={model}
        values={values}
        onMetricChange={onMetricChange}
      />
    );
  }
  if (model.engine === "conv2d") {
    return (
      <Conv2dView
        model={model}
        values={values}
        onMetricChange={onMetricChange}
      />
    );
  }
  return (
    <CosineSimilarityView
      model={model}
      values={values}
      onMetricChange={onMetricChange}
    />
  );
}

export default MatrixHeatmap;
