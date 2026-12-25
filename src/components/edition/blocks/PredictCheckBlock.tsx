"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleDot, RotateCcw } from "lucide-react";
import type { z } from "zod";
import type { PredictCheckBlockSchema } from "@/lib/schemas/edition";

type PredictCheckBlockData = z.infer<typeof PredictCheckBlockSchema>;

interface PredictCheckBlockProps {
  block: PredictCheckBlockData;
  onOpenPage?: (page: number) => void;
}

const LETTERS = ["A", "B", "C", "D"];

export function PredictCheckBlock({
  block,
  onOpenPage,
}: PredictCheckBlockProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedOption = block.options.find((o) => o.id === selectedId) ?? null;
  const isAnswered = selectedOption !== null;

  return (
    <section
      aria-label="Conceptual prediction checkpoint"
      className="border-l-[3px] border-[#0F766E] bg-[#F4F1EA]/65 px-5 py-6 sm:px-8 sm:py-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#0F766E]">
          Pause &amp; predict
        </span>
        {block.page && onOpenPage && (
          <button
            type="button"
            onClick={() => onOpenPage(block.page!)}
            aria-label={`Open source page ${block.page}`}
            className="font-mono-num border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
          >
            p.{block.page} ↗
          </button>
        )}
      </div>

      <p className="font-editorial mt-2.5 max-w-[60ch] text-[20px] font-medium leading-[1.38] text-[#18181B]">
        {block.prompt}
      </p>

      <div className="mt-5 divide-y divide-[#DFDACE] border-t border-b border-[#DFDACE]">
        {block.options.map((opt, idx) => {
          const isChosen = selectedId === opt.id;
          const letter = LETTERS[idx] ?? String(idx + 1);
          const showBestMarker =
            isAnswered && opt.isBest && !selectedOption?.isBest;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isAnswered}
              onClick={() => setSelectedId(opt.id)}
              className={`group flex w-full items-start justify-between gap-4 py-3.5 px-2 text-left transition ${
                !isAnswered
                  ? "hover:bg-white/65"
                  : isChosen
                    ? "bg-white/85"
                    : "opacity-65"
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`font-mono-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold transition ${
                    isChosen && opt.isBest
                      ? "bg-[#0F766E] text-white"
                      : isChosen && !opt.isBest
                        ? "bg-[#D97706] text-white"
                        : showBestMarker
                          ? "bg-[#0F766E]/15 text-[#0F766E]"
                          : "bg-white/80 text-[#52525B] group-hover:text-[#0F766E]"
                  }`}
                >
                  {isChosen && opt.isBest ? (
                    <Check className="h-3 w-3" />
                  ) : isChosen && !opt.isBest ? (
                    <CircleDot className="h-3 w-3" />
                  ) : (
                    letter
                  )}
                </span>

                <span
                  className={`text-[14.5px] leading-relaxed ${
                    isChosen
                      ? "font-medium text-[#18181B]"
                      : "text-[#27272A]"
                  }`}
                >
                  {opt.label}
                </span>
              </div>

              {isChosen && (
                <span
                  className={`shrink-0 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                    opt.isBest ? "text-[#0F766E]" : "text-[#B45309]"
                  }`}
                >
                  {opt.isBest ? "Paper’s finding" : "Your pick"}
                </span>
              )}
              {showBestMarker && (
                <span className="shrink-0 pt-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#0F766E]">
                  Actual finding
                </span>
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {selectedOption && (
          <motion.div
            key={selectedOption.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-[#52525B]">
                {selectedOption.isBest ? (
                  <span className="text-[#0F766E]">
                    Matches the paper’s actual finding
                  </span>
                ) : (
                  <span className="text-[#B45309]">
                    Not quite what the authors observed
                  </span>
                )}
              </p>
              <p className="mt-1.5 max-w-[66ch] text-[14px] leading-relaxed text-[#27272A]">
                {selectedOption.feedback}
              </p>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="mt-3.5 inline-flex items-center gap-1.5 border-b border-[#52525B]/40 pb-0.5 text-[11.5px] font-medium text-[#52525B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
              >
                <RotateCcw className="h-3 w-3" />
                Try another / Reset
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
