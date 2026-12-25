"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import type { z } from "zod";
import {
  runBfsSteps,
  runDijkstraSteps,
  runMarkovSteps,
  runPagerankSteps,
  type BfsStep,
  type DijkstraStep,
  type MarkovStep,
  type PagerankStep,
} from "@/lib/engines/graph";
import type { GraphStepperModelSchema } from "@/lib/schemas/simulation";

export type GraphStepperModel = z.infer<typeof GraphStepperModelSchema>;

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

const SVG_W = 560;
const SVG_H = 268;
const PAD_X = 68;
const PAD_Y = 50;

function metricsEqual(a: Record<string, number> | null, b: Record<string, number>): boolean {
  if (!a) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysB.every((k) => k in a && Math.abs(a[k] - b[k]) < 1e-9);
}

function buildMarkovMatrix(
  nodes: GraphStepperModel["nodes"],
  edges: GraphStepperModel["edges"],
  stayProb?: number,
): number[][] {
  const n = nodes.length;
  const idToIdx = new Map(nodes.map((node, idx) => [node.id, idx]));
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    const outEdges = edges.filter(
      (e) => e.from === nodes[i].id && idToIdx.has(e.to),
    );
    const crossEdges = outEdges.filter((e) => e.to !== nodes[i].id);

    if (stayProb !== undefined && Number.isFinite(stayProb) && n > 1) {
      const stay = Math.max(0.01, Math.min(0.98, stayProb));
      matrix[i][i] = stay;
      const remainder = 1 - stay;
      const crossWeightSum = crossEdges.reduce((acc, e) => acc + Math.max(0.0001, e.weight), 0);
      if (crossWeightSum > 0) {
        for (const e of crossEdges) {
          const j = idToIdx.get(e.to)!;
          matrix[i][j] += (Math.max(0.0001, e.weight) / crossWeightSum) * remainder;
        }
      } else {
        const share = remainder / (n - 1);
        for (let j = 0; j < n; j++) {
          if (j !== i) matrix[i][j] = share;
        }
      }
    } else {
      const total = outEdges.reduce((acc, e) => acc + Math.max(0.0001, e.weight), 0);
      if (total > 0) {
        for (const e of outEdges) {
          const j = idToIdx.get(e.to)!;
          matrix[i][j] += Math.max(0.0001, e.weight) / total;
        }
      } else {
        matrix[i][i] = 1;
      }
    }
  }

  // Final row normalization safeguard
  return matrix.map((row, i) => {
    const s = row.reduce((a, b) => a + b, 0);
    if (s <= 0) {
      const fallback = new Array(n).fill(0);
      fallback[i] = 1;
      return fallback;
    }
    return row.map((v) => v / s);
  });
}

export function GraphStepper({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<GraphStepperModel>) {
  const uid = useId().replace(/:/g, "");
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const onMetricChangeRef = useRef(onMetricChange);
  const lastMetricsRef = useRef<Record<string, number> | null>(null);
  const stepIndexRef = useRef(0);

  useEffect(() => {
    onMetricChangeRef.current = onMetricChange;
  }, [onMetricChange]);

  const startId = useMemo(() => {
    return model.nodes.some((n) => n.id === model.startId)
      ? model.startId
      : (model.nodes[0]?.id ?? "");
  }, [model.nodes, model.startId]);

  const damping = values[model.dampingParam ?? "damping"] ?? values.damping ?? 0.85;
  const stayProb = values.stayProb;
  const iterations = model.iterations ?? 10;

  const markovMatrix = useMemo(() => {
    if (model.engine !== "markov") return null;
    return buildMarkovMatrix(model.nodes, model.edges, stayProb);
  }, [model.engine, model.nodes, model.edges, stayProb]);

  const simulation = useMemo(() => {
    if (model.engine === "dijkstra") {
      return {
        kind: "dijkstra" as const,
        steps: runDijkstraSteps(model.nodes, model.edges, startId),
      };
    }
    if (model.engine === "bfs") {
      return {
        kind: "bfs" as const,
        steps: runBfsSteps(model.nodes, model.edges, startId),
      };
    }
    if (model.engine === "pagerank") {
      return {
        kind: "pagerank" as const,
        steps: runPagerankSteps(model.nodes, model.edges, damping, iterations),
      };
    }
    const labels = model.nodes.map((n) => n.label);
    const startIdx = Math.max(
      0,
      model.nodes.findIndex((n) => n.id === startId),
    );
    const initialDist = model.nodes.map((_, i) => (i === startIdx ? 1 : 0));
    const mat = markovMatrix ?? buildMarkovMatrix(model.nodes, model.edges, stayProb);
    return {
      kind: "markov" as const,
      steps: runMarkovSteps(labels, mat, initialDist, iterations),
    };
  }, [model.engine, model.nodes, model.edges, startId, damping, iterations, markovMatrix, stayProb]);

  const totalSteps = simulation.steps.length;
  const safeStepIndex = Math.min(Math.max(0, stepIndex), Math.max(0, totalSteps - 1));

  useEffect(() => {
    stepIndexRef.current = safeStepIndex;
  }, [safeStepIndex]);

  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) return;
    const timer = window.setInterval(() => {
      const next = stepIndexRef.current + 1;
      if (next >= totalSteps - 1) {
        setStepIndex(totalSteps - 1);
        setIsPlaying(false);
      } else {
        setStepIndex(next);
      }
    }, 950);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps]);

  useEffect(() => {
    const cb = onMetricChangeRef.current;
    if (!cb) return;
    const nextMetrics = { stepIndex: safeStepIndex, totalSteps };
    if (!metricsEqual(lastMetricsRef.current, nextMetrics)) {
      lastMetricsRef.current = nextMetrics;
      cb(nextMetrics);
    }
  }, [safeStepIndex, totalSteps]);

  // Normalize graph coordinates cleanly into SVG viewport
  const layout = useMemo(() => {
    const xs = model.nodes.map((n) => n.x);
    const ys = model.nodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const innerW = SVG_W - PAD_X * 2;
    const innerH = SVG_H - PAD_Y * 2;

    const map = new Map<string, { x: number; y: number }>();
    for (const n of model.nodes) {
      const px = spanX > 1e-6 ? PAD_X + ((n.x - minX) / spanX) * innerW : SVG_W / 2;
      const py = spanY > 1e-6 ? PAD_Y + ((n.y - minY) / spanY) * innerH : SVG_H / 2;
      map.set(n.id, { x: px, y: py });
    }
    return map;
  }, [model.nodes]);

  const idToIdx = useMemo(
    () => new Map(model.nodes.map((n, i) => [n.id, i])),
    [model.nodes],
  );

  const edgeLookup = useMemo(() => {
    return new Set(model.edges.map((e) => `${e.from}->${e.to}`));
  }, [model.edges]);

  const showWeights = useMemo(() => {
    if (model.engine === "dijkstra" || model.engine === "markov") return true;
    return model.edges.some((e) => Math.abs(e.weight - 1) > 1e-6);
  }, [model.engine, model.edges]);

  const currentStep = simulation.steps[safeStepIndex];
  const baseRadius = model.nodes.length > 7 ? 18 : 22;

  const dijkstraStep = simulation.kind === "dijkstra" ? (currentStep as DijkstraStep) : null;
  const bfsStep = simulation.kind === "bfs" ? (currentStep as BfsStep) : null;
  const pagerankStep = simulation.kind === "pagerank" ? (currentStep as PagerankStep) : null;
  const markovStep = simulation.kind === "markov" ? (currentStep as MarkovStep) : null;

  const activeNodeId = useMemo(() => {
    if (dijkstraStep) return dijkstraStep.activeNode;
    if (bfsStep) return bfsStep.activeNode;
    if (pagerankStep) {
      let best: string | null = null;
      let bestScore = -1;
      for (const n of model.nodes) {
        const s = pagerankStep.scores[n.id] ?? 0;
        if (s > bestScore) {
          bestScore = s;
          best = n.id;
        }
      }
      return best;
    }
    if (markovStep) {
      let bestIdx = 0;
      let bestVal = -1;
      markovStep.dist.forEach((v, i) => {
        if (v > bestVal) {
          bestVal = v;
          bestIdx = i;
        }
      });
      return model.nodes[bestIdx]?.id ?? null;
    }
    return null;
  }, [dijkstraStep, bfsStep, pagerankStep, markovStep, model.nodes]);

  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (safeStepIndex >= totalSteps - 1) {
        setStepIndex(0);
      }
      setIsPlaying(true);
    }
  };

  const maxFiniteDist = useMemo(() => {
    if (!dijkstraStep) return 1;
    const finite = Object.values(dijkstraStep.distances).filter((v) => Number.isFinite(v));
    return Math.max(1, ...finite);
  }, [dijkstraStep]);

  const markerDefault = `arrow-default-${uid}`;
  const markerTeal = `arrow-teal-${uid}`;
  const markerAmber = `arrow-amber-${uid}`;

  return (
    <div className="flex flex-col gap-3">
      {/* Header row: Engine label + Step pill + Equation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#E4E4E7] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#18181B]">
            {model.engine === "dijkstra"
              ? "Dijkstra Shortest Path"
              : model.engine === "bfs"
                ? "Breadth-First Search"
                : model.engine === "pagerank"
                  ? "PageRank Iteration"
                  : "Markov Chain"}
          </span>
          <span className="font-mono-num text-[11px] text-[#52525B]">
            Step {Math.min(safeStepIndex + 1, totalSteps)} / {totalSteps}
          </span>
        </div>

        {model.equationLabel && (
          <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-[#52525B]">
            {model.equationLabel}
          </span>
        )}
      </div>

      {/* SVG Graph Canvas */}
      <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`${model.engine} graph step ${safeStepIndex + 1} of ${totalSteps}`}
        >
          <defs>
            <marker
              id={markerDefault}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#A1A1AA" />
            </marker>
            <marker
              id={markerTeal}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0F766E" />
            </marker>
            <marker
              id={markerAmber}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#D97706" />
            </marker>
          </defs>

          {/* Subtle blueprint dot grid */}
          {Array.from({ length: 13 }).map((_, col) =>
            Array.from({ length: 6 }).map((__, row) => (
              <circle
                key={`g-${col}-${row}`}
                cx={24 + col * 42}
                cy={24 + row * 44}
                r="0.85"
                fill="#D4D4D8"
                opacity="0.6"
              />
            )),
          )}

          {/* Directed Edges */}
          {model.edges.map((edge, idx) => {
            const pFrom = layout.get(edge.from);
            const pTo = layout.get(edge.to);
            if (!pFrom || !pTo) return null;

            const isSelfLoop = edge.from === edge.to;
            const isRelaxed =
              dijkstraStep?.activeEdge?.[0] === edge.from &&
              dijkstraStep?.activeEdge?.[1] === edge.to;
            const isFromActive =
              (bfsStep?.activeNode === edge.from && bfsStep?.queue.includes(edge.to)) ||
              (pagerankStep && activeNodeId === edge.to) ||
              false;
            const isVisitedEdge =
              (dijkstraStep?.visited.includes(edge.from) &&
                dijkstraStep?.visited.includes(edge.to)) ||
              (bfsStep?.visited.includes(edge.from) && bfsStep?.visited.includes(edge.to)) ||
              false;

            const fromIdx = idToIdx.get(edge.from) ?? 0;
            const toIdx = idToIdx.get(edge.to) ?? 0;
            const markovProb = markovMatrix ? markovMatrix[fromIdx]?.[toIdx] ?? 0 : null;

            const strokeColor = isRelaxed
              ? "#D97706"
              : isFromActive || isVisitedEdge
                ? "#0F766E"
                : "#A1A1AA";
            const markerUrl = isRelaxed
              ? `url(#${markerAmber})`
              : isFromActive || isVisitedEdge
                ? `url(#${markerTeal})`
                : `url(#${markerDefault})`;

            const strokeWidth = isRelaxed
              ? 2.8
              : markovProb !== null
                ? 1.1 + markovProb * 2.4
                : isFromActive || isVisitedEdge
                  ? 2.0
                  : 1.4;

            const labelText =
              markovProb !== null
                ? markovProb.toFixed(2)
                : Number.isInteger(edge.weight)
                  ? String(edge.weight)
                  : edge.weight.toFixed(1);

            if (isSelfLoop) {
              const r = baseRadius;
              const loopPath = `M ${pFrom.x - r * 0.5} ${pFrom.y - r * 0.85} C ${pFrom.x - r * 1.4} ${pFrom.y - r * 2.35}, ${pFrom.x + r * 1.4} ${pFrom.y - r * 2.35}, ${pFrom.x + r * 0.5} ${pFrom.y - r * 0.9}`;
              return (
                <g key={`e-${idx}`}>
                  <path
                    d={loopPath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeOpacity={markovProb !== null ? 0.55 + markovProb * 0.45 : 0.85}
                    markerEnd={markerUrl}
                  />
                  {showWeights && (
                    <g transform={`translate(${pFrom.x}, ${pFrom.y - r * 2.02})`}>
                      <rect
                        x="-16"
                        y="-8"
                        width="32"
                        height="16"
                        rx="4"
                        fill="#FFFFFF"
                        stroke="#E4E4E7"
                        strokeWidth="1"
                      />
                      <text
                        textAnchor="middle"
                        y="3.5"
                        fill="#52525B"
                        fontSize="9.5"
                        className="font-mono-num"
                      >
                        {labelText}
                      </text>
                    </g>
                  )}
                </g>
              );
            }

            const dx = pTo.x - pFrom.x;
            const dy = pTo.y - pFrom.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;
            const nx = -uy;
            const ny = ux;

            const hasReverse = edgeLookup.has(`${edge.to}->${edge.from}`);
            const curveOffset = hasReverse ? 24 : 0;

            const fromR =
              pagerankStep
                ? baseRadius * (0.85 + Math.min(0.45, (pagerankStep.scores[edge.from] ?? 0) * 1.2))
                : baseRadius;
            const toR =
              pagerankStep
                ? baseRadius * (0.85 + Math.min(0.45, (pagerankStep.scores[edge.to] ?? 0) * 1.2))
                : baseRadius;

            const sx = pFrom.x + ux * (fromR + 2) + nx * (curveOffset * 0.28);
            const sy = pFrom.y + uy * (fromR + 2) + ny * (curveOffset * 0.28);
            const ex = pTo.x - ux * (toR + 4) + nx * (curveOffset * 0.28);
            const ey = pTo.y - uy * (toR + 4) + ny * (curveOffset * 0.28);
            const cx = (sx + ex) / 2 + nx * curveOffset;
            const cy = (sy + ey) / 2 + ny * curveOffset;

            const pathD = hasReverse
              ? `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
              : `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`;

            // Label point on curve midpoint (t = 0.5)
            const lx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
            const ly = 0.25 * sy + 0.5 * cy + 0.25 * ey;

            return (
              <g key={`e-${idx}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeOpacity={isRelaxed ? 1 : markovProb !== null ? 0.5 + markovProb * 0.5 : 0.8}
                  strokeDasharray={isRelaxed ? "6 4" : undefined}
                  markerEnd={markerUrl}
                >
                  {isRelaxed && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="20"
                      to="0"
                      dur="0.85s"
                      repeatCount="indefinite"
                    />
                  )}
                </path>

                {showWeights && (
                  <g transform={`translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`}>
                    <rect
                      x="-15"
                      y="-8"
                      width="30"
                      height="15.5"
                      rx="4"
                      fill="#FFFFFF"
                      stroke={isRelaxed ? "#FDE68A" : "#E4E4E7"}
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      y="3"
                      fill={isRelaxed ? "#92400E" : "#52525B"}
                      fontSize="9.5"
                      className="font-mono-num"
                    >
                      {labelText}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Graph Nodes */}
          {model.nodes.map((node, idx) => {
            const pos = layout.get(node.id);
            if (!pos) return null;

            const isActive = activeNodeId === node.id;
            const isVisited =
              dijkstraStep?.visited.includes(node.id) ||
              bfsStep?.visited.includes(node.id) ||
              false;
            const isQueued = bfsStep?.queue.includes(node.id) ?? false;

            const prScore = pagerankStep ? (pagerankStep.scores[node.id] ?? 0) : null;
            const mkProb = markovStep ? (markovStep.dist[idx] ?? 0) : null;
            const djDist = dijkstraStep ? (dijkstraStep.distances[node.id] ?? Infinity) : null;

            const r =
              prScore !== null
                ? baseRadius * (0.85 + Math.min(0.45, prScore * 1.2))
                : baseRadius;

            let fill = "#FFFFFF";
            let stroke = "#D4D4D8";
            let strokeWidth = 1.6;
            let textColor = "#18181B";

            if (dijkstraStep || bfsStep) {
              if (isActive) {
                fill = "#FFFBEB";
                stroke = "#D97706";
                strokeWidth = 2.4;
              } else if (isVisited) {
                fill = "#F0FDFA";
                stroke = "#0F766E";
                strokeWidth = 2;
                textColor = "#0F766E";
              } else if (isQueued) {
                fill = "#FFFFFF";
                stroke = "#0F766E";
                strokeWidth = 1.6;
              }
            } else {
              const prob = prScore ?? mkProb ?? 0;
              if (isActive) {
                fill = "#CCFBF1";
                stroke = "#0F766E";
                strokeWidth = 2.4;
                textColor = "#0F766E";
              } else if (prob > 0.25) {
                fill = "#F0FDFA";
                stroke = "#0F766E";
                strokeWidth = 1.8;
              }
            }

            const shortInside = node.label.length <= 4 ? node.label : node.id;
            const showFullBelow = node.label.length > 4;

            const subBadge =
              djDist !== null
                ? Number.isFinite(djDist)
                  ? `d=${djDist.toFixed(1)}`
                  : "d=∞"
                : prScore !== null
                  ? `${(prScore * 100).toFixed(0)}%`
                  : mkProb !== null
                    ? mkProb.toFixed(2)
                    : null;

            return (
              <g key={node.id} transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}>
                {/* Animated pulsing halo for active node */}
                {isActive && (
                  <circle
                    r={r + 5}
                    fill="none"
                    stroke={dijkstraStep || bfsStep ? "#D97706" : "#0F766E"}
                    strokeWidth="2"
                    strokeOpacity="0.45"
                  >
                    <animate
                      attributeName="r"
                      values={`${r + 3};${r + 11};${r + 3}`}
                      dur="1.5s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="stroke-opacity"
                      values="0.55;0.1;0.55"
                      dur="1.5s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                <circle
                  r={r}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={isQueued && !isVisited && !isActive ? "4 2.5" : undefined}
                />

                <text
                  textAnchor="middle"
                  y="4"
                  fill={textColor}
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {shortInside}
                </text>

                {showFullBelow && (
                  <text
                    textAnchor="middle"
                    y={r + 13}
                    fill="#18181B"
                    fontSize="10"
                    fontWeight="500"
                  >
                    {node.label}
                  </text>
                )}

                {subBadge && (
                  <g transform={`translate(0, ${showFullBelow ? r + 24 : r + 14})`}>
                    <rect
                      x="-20"
                      y="-7"
                      width="40"
                      height="13.5"
                      rx="6.75"
                      fill="#FFFFFF"
                      stroke="#E4E4E7"
                      strokeWidth="0.9"
                    />
                    <text
                      textAnchor="middle"
                      y="3"
                      fill="#52525B"
                      fontSize="9"
                      className="font-mono-num"
                    >
                      {subBadge}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Step narration pill + playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor:
                dijkstraStep || bfsStep ? "#D97706" : "#0F766E",
            }}
          />
          <p className="truncate text-xs text-[#18181B]" title={currentStep?.note}>
            {currentStep?.note ?? "Ready to step."}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Reset steps"
            onClick={() => {
              setIsPlaying(false);
              setStepIndex(0);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#0F766E] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Previous step"
            disabled={safeStepIndex <= 0}
            onClick={() => {
              setIsPlaying(false);
              setStepIndex((i) => Math.max(0, i - 1));
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] transition hover:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={isPlaying ? "Pause playback" : "Play steps"}
            onClick={handlePlayPause}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 text-xs font-medium text-white transition hover:bg-[#0D5F59]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Play
              </>
            )}
          </button>
          <button
            type="button"
            aria-label="Next step"
            disabled={safeStepIndex >= totalSteps - 1}
            onClick={() => {
              setIsPlaying(false);
              setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] transition hover:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal Probability / Distance Bars */}
      {dijkstraStep && (
        <div className="grid grid-cols-1 gap-1.5 pt-0.5 sm:grid-cols-2">
          {model.nodes.map((node) => {
            const dist = dijkstraStep.distances[node.id] ?? Infinity;
            const finite = Number.isFinite(dist);
            const pct = finite ? Math.min(100, (dist / maxFiniteDist) * 100) : 0;
            const isVisited = dijkstraStep.visited.includes(node.id);
            const isActive = dijkstraStep.activeNode === node.id;
            return (
              <div key={`bar-${node.id}`} className="flex items-center gap-2 text-xs">
                <span className="w-16 truncate font-medium text-[#52525B]" title={node.label}>
                  {node.label}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-[#E4E4E7]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: finite ? `${Math.max(4, pct)}%` : "0%",
                      backgroundColor: isActive ? "#D97706" : isVisited ? "#0F766E" : "#A1A1AA",
                    }}
                  />
                </div>
                <span className="font-mono-num w-10 text-right text-[11px] font-medium text-[#18181B]">
                  {finite ? dist.toFixed(1) : "∞"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {bfsStep && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E4E4E7] pt-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#52525B]">Visited:</span>
            {bfsStep.visited.length === 0 ? (
              <span className="font-mono-num text-[#A1A1AA]">—</span>
            ) : (
              bfsStep.visited.map((id) => (
                <span
                  key={`v-${id}`}
                  className="font-mono-num rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]"
                >
                  {id}
                </span>
              ))
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#52525B]">Queue:</span>
            {bfsStep.queue.length === 0 ? (
              <span className="font-mono-num text-[#A1A1AA]">empty</span>
            ) : (
              bfsStep.queue.map((id) => (
                <span
                  key={`q-${id}`}
                  className="font-mono-num rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]"
                >
                  {id}
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {pagerankStep && (
        <div className="grid grid-cols-1 gap-1.5 pt-0.5 sm:grid-cols-2">
          {model.nodes.map((node) => {
            const score = pagerankStep.scores[node.id] ?? 0;
            const pct = Math.max(0, Math.min(100, score * 100));
            const isTop = activeNodeId === node.id;
            return (
              <div key={`pr-${node.id}`} className="flex items-center gap-2 text-xs">
                <span className="w-16 truncate font-medium text-[#52525B]" title={node.label}>
                  {node.label}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-[#E4E4E7]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isTop ? "#0F766E" : "#5EEAD4",
                    }}
                  />
                </div>
                <span className="font-mono-num w-12 text-right text-[11px] font-medium text-[#18181B]">
                  {pct.toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {markovStep && (
        <div className="grid grid-cols-1 gap-1.5 pt-0.5 sm:grid-cols-2">
          {markovStep.labels.map((label, idx) => {
            const prob = markovStep.dist[idx] ?? 0;
            const pct = Math.max(0, Math.min(100, prob * 100));
            const isTop = activeNodeId === model.nodes[idx]?.id;
            return (
              <div key={`mk-${idx}`} className="flex items-center gap-2 text-xs">
                <span className="w-16 truncate font-medium text-[#52525B]" title={label}>
                  {label}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-[#E4E4E7]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isTop ? "#0F766E" : "#99F6E4",
                    }}
                  />
                </div>
                <span className="font-mono-num w-12 text-right text-[11px] font-medium text-[#18181B]">
                  {prob.toFixed(3)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
