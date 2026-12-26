"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, GitBranch, Play, RotateCcw } from "lucide-react";
import type { FlowchartBlock } from "@/lib/schemas/edition";

interface FlowchartBlockProps {
  block: FlowchartBlock;
  onOpenPage?: (page: number) => void;
}

interface PositionedNode {
  node: FlowchartBlock["nodes"][number];
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
}

function assignLayers(
  nodes: FlowchartBlock["nodes"],
  edges: FlowchartBlock["edges"],
): Map<string, number> {
  const layerMap = new Map<string, number>();
  const hasExplicit = nodes.some((n) => typeof n.layer === "number");
  if (hasExplicit) {
    for (const n of nodes) layerMap.set(n.id, n.layer ?? 0);
    return layerMap;
  }

  const ids = new Set(nodes.map((n) => n.id));
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    adj.get(e.from)!.push(e.to);
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  const queue = nodes
    .filter((n) => (inDeg.get(n.id) ?? 0) === 0 || n.kind === "start")
    .map((n) => n.id);
  const visited = new Set<string>();
  for (const id of queue) {
    layerMap.set(id, 0);
    visited.add(id);
  }

  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    const ul = layerMap.get(u) ?? 0;
    for (const v of adj.get(u) ?? []) {
      const nextLayer = Math.min(7, ul + 1);
      if (!visited.has(v)) {
        visited.add(v);
        layerMap.set(v, nextLayer);
        queue.push(v);
      }
    }
  }
  for (const n of nodes) {
    if (!layerMap.has(n.id)) layerMap.set(n.id, 0);
  }
  return layerMap;
}

export function FlowchartBlockView({ block, onOpenPage }: FlowchartBlockProps) {
  const layout = useMemo(() => {
    const layerMap = assignLayers(block.nodes, block.edges);
    const groups = new Map<number, FlowchartBlock["nodes"]>();
    for (const n of block.nodes) {
      const l = layerMap.get(n.id) ?? 0;
      const arr = groups.get(l) ?? [];
      arr.push(n);
      groups.set(l, arr);
    }
    const sortedLayers = Array.from(groups.keys()).sort((a, b) => a - b);
    const isLR = block.direction === "LR" && sortedLayers.length <= 5;
    const nodeW = isLR ? 148 : 178;
    const nodeH = 56;
    const gapMain = isLR ? 76 : 56;
    const gapCross = isLR ? 26 : 28;
    const pad = 28;

    const maxGroupSize = Math.max(...Array.from(groups.values()).map((g) => g.length));
    const totalCross = maxGroupSize * (isLR ? nodeH : nodeW) + (maxGroupSize - 1) * gapCross;
    const totalMain = sortedLayers.length * (isLR ? nodeW : nodeH) + (sortedLayers.length - 1) * gapMain;

    const positioned: PositionedNode[] = [];
    const posMap = new Map<string, PositionedNode>();

    sortedLayers.forEach((l, li) => {
      const row = groups.get(l) ?? [];
      const rowSpan = row.length * (isLR ? nodeH : nodeW) + (row.length - 1) * gapCross;
      const crossStart = pad + (totalCross - rowSpan) / 2;
      row.forEach((node, idx) => {
        const mainPos = pad + li * ((isLR ? nodeW : nodeH) + gapMain);
        const crossPos = crossStart + idx * ((isLR ? nodeH : nodeW) + gapCross);
        const pn: PositionedNode = {
          node,
          x: isLR ? mainPos : crossPos,
          y: isLR ? crossPos : mainPos,
          w: nodeW,
          h: nodeH,
          layer: l,
        };
        positioned.push(pn);
        posMap.set(node.id, pn);
      });
    });

    const width = (isLR ? totalMain : totalCross) + pad * 2;
    const height = (isLR ? totalCross : totalMain) + pad * 2;
    return { positioned, posMap, width, height, isLR };
  }, [block]);

  const orderedIds = useMemo(
    () => layout.positioned.map((p) => p.node.id),
    [layout.positioned],
  );
  const [selectedId, setSelectedId] = useState<string>(orderedIds[0] ?? "");
  const activeNode =
    block.nodes.find((n) => n.id === selectedId) ?? block.nodes[0];

  const { upstream, downstream, connectedEdges } = useMemo(() => {
    const up = new Set<string>();
    const down = new Set<string>();
    const edgeSet = new Set<number>();
    block.edges.forEach((e, idx) => {
      if (e.to === selectedId) {
        up.add(e.from);
        edgeSet.add(idx);
      }
      if (e.from === selectedId) {
        down.add(e.to);
        edgeSet.add(idx);
      }
    });
    return { upstream: up, downstream: down, connectedEdges: edgeSet };
  }, [block.edges, selectedId]);

  const activeIdx = orderedIds.indexOf(selectedId);

  function stepNext() {
    if (!orderedIds.length) return;
    setSelectedId(orderedIds[(activeIdx + 1) % orderedIds.length]);
  }

  const markerId = `fc-arrow-${block.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const markerActiveId = `${markerId}-active`;

  return (
    <section className="pa-paper-shadow overflow-hidden rounded-xl border border-[#E7E3DA] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E3DA] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
            <GitBranch className="h-3.5 w-3.5" />
            <span>Interactive Flowchart</span>
          </div>
          <h3 className="font-editorial mt-1 text-[21px] font-medium leading-snug text-[#18181B]">
            {block.title}
          </h3>
          {block.subtitle && (
            <p className="mt-1 max-w-[64ch] text-xs leading-relaxed text-[#71717A]">
              {block.subtitle}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={stepNext}
            className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#0F766E]"
          >
            {activeIdx >= orderedIds.length - 1 ? (
              <RotateCcw className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3" />
            )}
            <span>
              Trace {activeIdx + 1}/{orderedIds.length}
            </span>
          </button>
          {block.page && onOpenPage && (
            <button
              type="button"
              onClick={() => onOpenPage(block.page!)}
              className="font-mono-num rounded-full border border-[#E7E3DA] px-2.5 py-1 text-[10.5px] text-[#52525B] transition hover:border-[#D97706] hover:text-[#B45309]"
            >
              p.{block.page} ↗
            </button>
          )}
        </div>
      </div>

      {/* SVG Flowchart Canvas */}
      <div className="overflow-x-auto bg-[#FAF9F6] px-3 py-4">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block w-full max-w-[820px]"
          style={{ minWidth: `${Math.min(layout.width, 520)}px` }}
          role="img"
          aria-label={block.title}
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#A8A29E" />
            </marker>
            <marker
              id={markerActiveId}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0F766E" />
            </marker>
          </defs>

          {/* Directed Edges */}
          {block.edges.map((edge, idx) => {
            const from = layout.posMap.get(edge.from);
            const to = layout.posMap.get(edge.to);
            if (!from || !to) return null;

            const isConnected = connectedEdges.has(idx);
            let x1: number, y1: number, x2: number, y2: number, d: string, lx: number, ly: number;

            if (layout.isLR) {
              x1 = from.x + from.w;
              y1 = from.y + from.h / 2;
              x2 = to.x;
              y2 = to.y + to.h / 2;
              const mx = (x1 + x2) / 2;
              d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
              lx = mx;
              ly = (y1 + y2) / 2 - 7;
            } else {
              const goingUp = to.y < from.y;
              if (goingUp) {
                x1 = from.x + from.w;
                y1 = from.y + from.h / 2;
                x2 = to.x + to.w;
                y2 = to.y + to.h / 2;
                const bulge = Math.max(x1, x2) + 34;
                d = `M ${x1} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x2} ${y2}`;
                lx = bulge - 8;
                ly = (y1 + y2) / 2;
              } else {
                x1 = from.x + from.w / 2;
                y1 = from.y + from.h;
                x2 = to.x + to.w / 2;
                y2 = to.y;
                const my = (y1 + y2) / 2;
                d = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
                lx = (x1 + x2) / 2;
                ly = my;
              }
            }

            return (
              <g key={`${edge.from}-${edge.to}-${idx}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={isConnected ? "#0F766E" : "#C7C2B6"}
                  strokeWidth={isConnected ? 2.2 : 1.35}
                  strokeDasharray={edge.dashed ? "5 4" : undefined}
                  opacity={isConnected ? 1 : 0.72}
                  markerEnd={`url(#${isConnected ? markerActiveId : markerId})`}
                  style={{ transition: "stroke 200ms ease, opacity 200ms ease" }}
                />
                {edge.label && (
                  <g transform={`translate(${lx}, ${ly})`}>
                    <rect
                      x={-Math.max(20, edge.label.length * 3.4 + 6)}
                      y={-9}
                      width={Math.max(40, edge.label.length * 6.8 + 12)}
                      height={16}
                      rx={8}
                      fill={isConnected ? "#F0FDFA" : "#FAF9F6"}
                      stroke={isConnected ? "#0F766E" : "#E7E3DA"}
                      strokeWidth={0.9}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="9.5"
                      fontWeight={isConnected ? 600 : 500}
                      fill={isConnected ? "#0F766E" : "#52525B"}
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {layout.positioned.map((pn) => {
            const { node, x, y, w, h } = pn;
            const isSelected = node.id === selectedId;
            const isNeighbor = upstream.has(node.id) || downstream.has(node.id);
            const isDecision = node.kind === "decision";
            const isTerminal = node.kind === "start" || node.kind === "end";
            const stroke = isSelected
              ? "#0F766E"
              : isDecision
                ? "#D97706"
                : isNeighbor
                  ? "#0F766E"
                  : "#D6D1C4";
            const fill = isSelected
              ? "#F0FDFA"
              : isDecision
                ? "#FFFBEB"
                : node.kind === "data"
                  ? "#F4F1EA"
                  : "#FFFFFF";
            const rx = isTerminal ? h / 2 : 10;

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={node.label}
                onClick={() => setSelectedId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(node.id);
                  }
                }}
                style={{
                  cursor: "pointer",
                  opacity: isSelected || isNeighbor ? 1 : 0.72,
                  transition: "opacity 200ms ease",
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={rx}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? 2.2 : 1.25}
                />
                <text
                  x={x + w / 2}
                  y={y + 16}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight={600}
                  letterSpacing="0.09em"
                  fill={isDecision ? "#B45309" : isSelected ? "#0F766E" : "#71717A"}
                >
                  {node.kind.toUpperCase()}
                </text>
                <foreignObject x={x + 8} y={y + 21} width={w - 16} height={h - 24}>
                  <div className="flex h-full items-center justify-center text-center text-[11px] font-medium leading-tight text-[#18181B]">
                    <span className="line-clamp-2">{node.label}</span>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Rich Node Inspector */}
      {activeNode && (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeNode.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="border-t border-[#E7E3DA] bg-white px-5 py-4 sm:px-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                    activeNode.kind === "decision"
                      ? "bg-[#FEF3C7] text-[#B45309]"
                      : "bg-[#F0FDFA] text-[#0F766E]"
                  }`}
                >
                  {activeNode.kind}
                </span>
                <h4 className="font-editorial text-lg font-medium text-[#18181B]">
                  {activeNode.label}
                </h4>
              </div>

              <button
                type="button"
                onClick={stepNext}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[#0F766E] hover:underline"
              >
                Next step
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#3F3F46]">
              {activeNode.summary}
            </p>
            {activeNode.details && (
              <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
                {activeNode.details}
              </p>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {activeNode.example && (
                <div className="rounded-lg bg-[#FAF9F6] px-3 py-2 text-xs text-[#3F3F46]">
                  <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
                    Concrete example
                  </span>
                  <span className="mt-0.5 block leading-relaxed">{activeNode.example}</span>
                </div>
              )}
              {activeNode.caveat && (
                <div className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                  <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#B45309]">
                    Trade-off / caveat
                  </span>
                  <span className="mt-0.5 block leading-relaxed">{activeNode.caveat}</span>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </section>
  );
}
