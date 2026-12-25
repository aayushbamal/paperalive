"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { z } from "zod";
import type { StepWalkthroughBlockSchema } from "@/lib/schemas/edition";
import { KatexMath } from "@/components/edition/KatexMath";

type StepWalkthroughBlockData = z.infer<typeof StepWalkthroughBlockSchema>;

interface StepWalkthroughBlockProps {
  block: StepWalkthroughBlockData;
  onOpenPage?: (page: number) => void;
}

export function StepWalkthroughBlock({
  block,
  onOpenPage,
}: StepWalkthroughBlockProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [whyOpen, setWhyOpen] = useState(false);

  const safeIdx = Math.min(activeIdx, Math.max(0, block.steps.length - 1));
  const step = block.steps[safeIdx];

  function goTo(idx: number) {
    const next = Math.max(0, Math.min(block.steps.length - 1, idx));
    setActiveIdx(next);
    setWhyOpen(false);
  }

  if (!step) return null;

  return (
    <section className="border-t border-b border-[#E7E3DA] bg-white px-5 py-6 sm:px-7 sm:py-7 pa-paper-shadow">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
            Step-by-step walkthrough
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

      {/* Crisp numbered step pills with layoutId active indicator */}
      <div
        role="tablist"
        aria-label="Walkthrough steps"
        className="mt-6 flex flex-wrap gap-1.5 border-b border-[#E7E3DA] pb-3"
      >
        {block.steps.map((s, idx) => {
          const isActive = idx === safeIdx;
          const ordinal = String(idx + 1).padStart(2, "0");
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => goTo(idx)}
              className={`relative inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                isActive
                  ? "text-white"
                  : "text-[#52525B] hover:bg-[#F4F1EA] hover:text-[#18181B]"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`step-active-${block.id}`}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[#18181B]"
                />
              )}
              <span
                className={`font-mono-num relative z-10 text-[10.5px] ${
                  isActive ? "text-[#5EEAD4]" : "text-[#71717A]"
                }`}
              >
                {ordinal}
              </span>
              <span className="relative z-10 whitespace-nowrap">{s.tag}</span>
            </button>
          );
        })}
      </div>

      {/* Animated step body */}
      <div className="mt-6 min-h-[170px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step.id}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            role="tabpanel"
            className="space-y-4"
          >
            <div>
              <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.14em] text-[#71717A]">
                <span className="font-mono-num font-semibold text-[#0F766E]">
                  Step {String(safeIdx + 1).padStart(2, "0")}
                </span>
                <span>·</span>
                <span>{step.tag}</span>
              </div>
              <h4 className="font-editorial mt-1.5 text-[21px] font-medium text-[#18181B]">
                {step.title}
              </h4>
            </div>

            <p className="max-w-[66ch] text-[15.5px] leading-[1.72] text-[#27272A]">
              {step.explanation}
            </p>

            {step.latex && (
              <div className="bg-[#F4F1EA]/75 px-4 py-4">
                <KatexMath
                  latex={step.latex}
                  displayMode
                  ariaLabel={`${step.title} equation`}
                />
              </div>
            )}

            {step.exampleIO && (
              <div className="border-l-2 border-[#0F766E]/55 bg-[#FAF9F6] px-4 py-2.5">
                <span className="mr-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
                  Example
                </span>
                <span className="font-mono-num text-[12.5px] text-[#27272A]">
                  {step.exampleIO}
                </span>
              </div>
            )}

            {/* Smooth "Why this step matters" expandable note */}
            {step.whyNeeded && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={whyOpen}
                  onClick={() => setWhyOpen((open) => !open)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B45309] transition hover:text-[#92400E]"
                >
                  <span>Why this step matters</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      whyOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {whyOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <p className="mt-2.5 border-l-2 border-[#D97706]/55 bg-[#FEF3C7]/35 px-4 py-2.5 text-[13.5px] leading-relaxed text-[#52525B]">
                        {step.whyNeeded}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer Prev / Next controls */}
      <div className="mt-7 flex items-center justify-between border-t border-[#E7E3DA] pt-4">
        <button
          type="button"
          onClick={() => goTo(safeIdx - 1)}
          disabled={safeIdx === 0}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#52525B] transition hover:text-[#18181B] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>

        <span className="font-mono-num text-[11px] text-[#71717A]">
          {String(safeIdx + 1).padStart(2, "0")} /{" "}
          {String(block.steps.length).padStart(2, "0")}
        </span>

        <button
          type="button"
          onClick={() => goTo(safeIdx + 1)}
          disabled={safeIdx === block.steps.length - 1}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0F766E] transition hover:text-[#0D5F59] disabled:cursor-not-allowed disabled:opacity-35"
        >
          Next step
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}
