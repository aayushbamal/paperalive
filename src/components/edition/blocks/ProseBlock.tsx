"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { z } from "zod";
import type { DepthMode, ProseBlockSchema } from "@/lib/schemas/edition";

type ProseBlockData = z.infer<typeof ProseBlockSchema>;

interface ProseBlockProps {
  block: ProseBlockData;
  depth?: DepthMode;
  onOpenPage?: (page: number) => void;
}

export function ProseBlock({
  block,
  depth = "standard",
  onOpenPage,
}: ProseBlockProps) {
  const rawText = block.depth[depth] ?? block.depth.standard;
  const paragraphs = rawText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const proseContent = (
    <div className="min-w-0">
      {(block.heading || (block.page && onOpenPage)) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {block.heading && (
            <h3 className="font-editorial text-[22px] font-medium leading-snug tracking-[-0.015em] text-[#18181B] sm:text-[24px]">
              {block.heading}
            </h3>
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
        <blockquote className="font-editorial mb-5 border-l-2 border-[#D97706]/55 pl-5 text-[19px] italic leading-[1.58] text-[#27272A]">
          “{block.quote.replace(/^[“"]|[”"]$/g, "")}”
        </blockquote>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={depth}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="space-y-4"
        >
          {paragraphs.map((para, idx) => (
            <p
              key={idx}
              className={`max-w-[66ch] text-[17px] leading-[1.78] tracking-[-0.004em] text-[#27272A] ${
                block.dropCap && idx === 0 ? "pa-dropcap" : ""
              }`}
            >
              {para}
              {idx === paragraphs.length - 1 &&
                !block.heading &&
                block.page &&
                !onOpenPage && (
                  <span className="font-mono-num ml-2 text-[10.5px] text-[#71717A]">
                    p.{block.page}
                  </span>
                )}
            </p>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  if (!block.sidenote) {
    return <article className="min-w-0">{proseContent}</article>;
  }

  return (
    <article className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_196px] xl:items-start xl:gap-8">
      {proseContent}
      <aside
        aria-label="Margin sidenote"
        className="border-l-2 border-[#D97706]/45 pl-3.5 xl:mt-1 xl:border-l xl:border-t xl:border-[#E7E3DA] xl:border-l-[#D97706]/55 xl:bg-[#F4F1EA]/40 xl:py-3 xl:pl-3.5 xl:pr-3"
      >
        <p className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#B45309]">
          Margin note
        </p>
        <p className="font-editorial text-[13.5px] italic leading-[1.58] text-[#52525B]">
          {block.sidenote}
        </p>
      </aside>
    </article>
  );
}
