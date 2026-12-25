"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowRight } from "lucide-react";
import type { z } from "zod";
import type { ConceptDiagramBlockSchema } from "@/lib/schemas/edition";

type ConceptDiagramBlockData = z.infer<typeof ConceptDiagramBlockSchema>;
type DiagramNode = ConceptDiagramBlockData["nodes"][number];

interface ConceptDiagramBlockProps {
  block: ConceptDiagramBlockData;
  onOpenPage?: (page: number) => void;
}

function FlowArrow() {
  return (
    <>
      <div
        aria-hidden="true"
        className="hidden shrink-0 items-center justify-center px-1.5 text-[#A8A29E] md:flex"
      >
        <svg width="22" height="12" viewBox="0 0 22 12" fill="none">
          <line
            x1="0"
            y1="6"
            x2="18"
            y2="6"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <polyline
            points="13,1.5 19,6 13,10.5"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div
        aria-hidden="true"
        className="flex justify-center py-1 text-[#A8A29E] md:hidden"
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </div>
    </>
  );
}

export function ConceptDiagramBlock({
  block,
  onOpenPage,
}: ConceptDiagramBlockProps) {
  const { primaryNodes, compareNodes } = useMemo(() => {
    const primary: DiagramNode[] = [];
    const compare: DiagramNode[] = [];
    for (const n of block.nodes) {
      if (n.lane === "compare") compare.push(n);
      else primary.push(n);
    }
    return { primaryNodes: primary, compareNodes: compare };
  }, [block.nodes]);

  const defaultId = primaryNodes[0]?.id ?? compareNodes[0]?.id ?? "";
  const [selectedId, setSelectedId] = useState<string>(defaultId);

  const selectedNode =
    block.nodes.find((n) => n.id === selectedId) ?? block.nodes[0];

  function renderLane(nodes: DiagramNode[], isCompare: boolean) {
    const compact = nodes.length >= 4;
    return (
      <div
        className={
          compact
            ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            : "flex flex-col items-stretch md:flex-row md:items-stretch"
        }
      >
        {nodes.map((node, idx) => {
          const isSelected = selectedNode?.id === node.id;
          return (
            <React.Fragment key={node.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedId(node.id)}
                className={`group min-w-0 flex-1 rounded-lg px-3.5 py-3 text-left transition ${
                  isSelected
                    ? "bg-white ring-2 ring-[#0F766E] pa-paper-shadow"
                    : isCompare
                      ? "border border-[#E2DDD2] bg-[#FAF9F6]/85 opacity-85 hover:opacity-100 hover:bg-white"
                      : "border border-[#E7E3DA] bg-white opacity-90 hover:border-[#0F766E]/50 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
                      isSelected ? "text-[#0F766E]" : "text-[#71717A]"
                    }`}
                  >
                    {node.role}
                  </span>
                  <span className="font-mono-num text-[10px] text-[#A1A1AA]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
                <p className="font-editorial mt-1 text-[15px] font-medium leading-snug text-[#18181B]">
                  {node.label}
                </p>
              </button>
              {!compact && idx < nodes.length - 1 && <FlowArrow />}
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <figure className="border-t-2 border-b border-[#E7E3DA] border-t-[#18181B]/15 bg-[#F4F1EA]/55 px-5 py-6 sm:px-7 sm:py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
            System diagram
          </p>
          <h3 className="font-editorial mt-1 text-[22px] font-medium leading-snug tracking-[-0.015em] text-[#18181B]">
            {block.title}
          </h3>
          {block.subtitle && (
            <p className="mt-1 max-w-[62ch] text-[13.5px] leading-relaxed text-[#71717A]">
              {block.subtitle}
            </p>
          )}
        </div>
        {block.page && onOpenPage && (
          <button
            type="button"
            onClick={() => onOpenPage(block.page!)}
            aria-label={`Open source page ${block.page}`}
            className="font-mono-num shrink-0 border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
          >
            p.{block.page} ↗
          </button>
        )}
      </div>

      <p className="mt-4 text-[11px] text-[#71717A]">
        Select any stage to inspect its input, transformation, output, and ablation impact.
      </p>

      {/* Primary pipeline */}
      {primaryNodes.length > 0 && (
        <div className="mt-4">{renderLane(primaryNodes, false)}</div>
      )}

      {/* Optional comparison lane */}
      {compareNodes.length > 0 && (
        <div className="mt-5 border-t border-dashed border-[#D6D1C4] pt-4">
          <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            Comparison / Alternative path
          </p>
          {renderLane(compareNodes, true)}
        </div>
      )}

      {/* Detail ledger */}
      <AnimatePresence mode="wait" initial={false}>
        {selectedNode && (
          <motion.div
            key={selectedNode.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mt-6 border-t border-[#DFDACE] pt-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h4 className="font-editorial text-[19px] font-medium text-[#18181B]">
                  {selectedNode.label}
                </h4>
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#0F766E]">
                  {selectedNode.role}
                </span>
              </div>
              {selectedNode.lane === "compare" && (
                <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">
                  Compare lane
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto_1.35fr_auto_1fr] md:items-start">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
                  Input
                </p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-[#27272A]">
                  {selectedNode.input}
                </p>
              </div>

              <ArrowRight
                aria-hidden="true"
                className="mt-5 hidden h-3.5 w-3.5 text-[#A8A29E] md:block"
              />

              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
                  Transform
                </p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-[#18181B]">
                  {selectedNode.transform}
                </p>
              </div>

              <ArrowRight
                aria-hidden="true"
                className="mt-5 hidden h-3.5 w-3.5 text-[#A8A29E] md:block"
              />

              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
                  Output
                </p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-[#27272A]">
                  {selectedNode.output}
                </p>
              </div>
            </div>

            <div className="mt-5 border-l-2 border-[#D97706] bg-[#FEF3C7]/40 px-4 py-2.5 text-[13px] leading-relaxed text-[#52525B]">
              <span className="font-semibold text-[#B45309]">
                What breaks if removed?{" "}
              </span>
              {selectedNode.ifRemoved}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </figure>
  );
}
