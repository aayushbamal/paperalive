"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { z } from "zod";
import type { SymbolEquationBlockSchema } from "@/lib/schemas/edition";
import { KatexMath } from "@/components/edition/KatexMath";

type SymbolEquationBlockData = z.infer<typeof SymbolEquationBlockSchema>;

interface SymbolEquationBlockProps {
  block: SymbolEquationBlockData;
  onOpenPage?: (page: number) => void;
}

export function SymbolEquationBlock({
  block,
  onOpenPage,
}: SymbolEquationBlockProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const activeSymbol = block.symbols[selectedIdx] ?? block.symbols[0];

  return (
    <figure className="border-t-2 border-b border-[#E7E3DA] border-t-[#18181B]/15 bg-[#F4F1EA]/70 px-5 py-6 sm:px-8 sm:py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
          {block.label}
        </span>
        {block.page && onOpenPage && (
          <button
            type="button"
            onClick={() => onOpenPage(block.page!)}
            aria-label={`Inspect equation on page ${block.page}`}
            className="font-mono-num border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
          >
            p.{block.page} ↗
          </button>
        )}
      </div>

      <div className="my-5 py-2 text-[1.08rem] sm:text-[1.18rem]">
        <KatexMath latex={block.latex} displayMode ariaLabel={block.label} />
      </div>

      <p className="mx-auto max-w-[60ch] text-center text-[13.5px] leading-relaxed text-[#52525B]">
        {block.summary}
      </p>

      {block.symbols.length > 0 && (
        <div className="mt-6 border-t border-[#E2DDD2] pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
              Inspect each symbol
            </span>
            <span className="font-mono-num text-[10px] text-[#71717A]">
              {selectedIdx + 1} / {block.symbols.length}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Equation symbols"
            className="flex flex-wrap gap-2"
          >
            {block.symbols.map((sym, idx) => {
              const isSelected = idx === selectedIdx;
              const usePlain =
                !sym.latex &&
                /\s/.test(sym.symbol) &&
                !sym.symbol.includes("\\");
              return (
                <button
                  key={`${sym.symbol}-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedIdx(idx)}
                  className={`relative inline-flex items-center rounded-md px-3 py-1.5 text-[14px] transition ${
                    isSelected
                      ? "bg-white text-[#0F766E] shadow-[0_1px_2px_rgba(24,24,27,0.06)] ring-1 ring-[#0F766E]/35"
                      : "bg-transparent text-[#27272A] hover:bg-white/75 hover:text-[#0F766E]"
                  }`}
                >
                  {usePlain ? (
                    <span className="font-editorial italic">{sym.symbol}</span>
                  ) : (
                    <KatexMath latex={sym.latex ?? sym.symbol} />
                  )}
                  {isSelected && (
                    <motion.span
                      layoutId={`sym-underline-${block.id}`}
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[#0F766E]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeSymbol && (
              <motion.div
                key={`${activeSymbol.symbol}-${selectedIdx}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                role="tabpanel"
                className="mt-5 border-l-2 border-[#0F766E] pl-4"
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-editorial text-[19px] font-medium text-[#18181B]">
                    {activeSymbol.name}
                  </span>
                  {activeSymbol.shapeOrUnit && (
                    <span className="font-mono-num rounded-sm bg-white/80 px-2 py-0.5 text-[11px] text-[#0F766E]">
                      {activeSymbol.shapeOrUnit}
                    </span>
                  )}
                </div>

                <p className="mt-1.5 max-w-[64ch] text-[14.5px] leading-relaxed text-[#27272A]">
                  {activeSymbol.meaning}
                </p>

                {activeSymbol.whyItMatters && (
                  <p className="mt-2.5 max-w-[64ch] text-[13px] leading-relaxed text-[#52525B]">
                    <span className="font-medium text-[#B45309]">
                      Why it matters:{" "}
                    </span>
                    {activeSymbol.whyItMatters}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </figure>
  );
}
