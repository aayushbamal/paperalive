"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { z } from "zod";
import type { DepthMode, ProseBlockSchema } from "@/lib/schemas/edition";

type ProseBlockData = z.infer<typeof ProseBlockSchema>;

interface ProseBlockProps {
  block: ProseBlockData;
  depth: DepthMode;
  onOpenPage?: (page: number) => void;
}

export function ProseBlock({ block, depth, onOpenPage }: ProseBlockProps) {
  const raw = block.depth[depth];
  const paragraphs = raw
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article className="relative">
      <div className={block.sidenote ? "xl:grid xl:grid-cols-[minmax(0,1fr)_188px] xl:gap-7" : ""}>
        <div className="min-w-0">
          {(block.heading || block.page) && (
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
              {block.heading ? (
                <h3 className="font-editorial text-[23px] font-medium leading-snug tracking-[-0.015em] text-[#18181B]">
                  {block.heading}
                </h3>
              ) : (
                <span />
              )}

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
          )}

          {block.quote && (
            <blockquote className="font-editorial mb-5 border-l-2 border-[#0F766E]/60 pl-5 text-[19px] italic leading-relaxed text-[#3F3F46]">
              “{block.quote}”
            </blockquote>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={depth}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="space-y-4 text-[17px] leading-[1.78] text-[#27272A]"
            >
              {paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className={idx === 0 && block.dropCap ? "pa-dropcap" : ""}
                >
                  {para}
                </p>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>

        {block.sidenote && (
          <aside className="mt-5 border-l-2 border-[#D97706]/55 bg-[#FFFBEB]/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-[#52525B] xl:mt-1 xl:self-start xl:bg-transparent xl:py-0.5 xl:pl-4 xl:pr-0">
            <span className="mb-1 block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#B45309]">
              Margin note
            </span>
            {block.sidenote}
          </aside>
        )}
      </div>
    </article>
  );
}
