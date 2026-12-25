"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Star } from "lucide-react";
import type { z } from "zod";
import type { TableExplorerBlockSchema } from "@/lib/schemas/edition";

type TableExplorerBlockData = z.infer<typeof TableExplorerBlockSchema>;

interface TableExplorerBlockProps {
  block: TableExplorerBlockData;
  onOpenPage?: (page: number) => void;
}

const NUMERIC_CELL_RE = /^[+\-−~≈<>]?\$?\d[\d.,]*[a-zA-Z%]*$/;

export function TableExplorerBlock({
  block,
  onOpenPage,
}: TableExplorerBlockProps) {
  const defaultRowId = useMemo(
    () =>
      block.rows.find((r) => r.highlight)?.id ?? block.rows[0]?.id ?? "",
    [block.rows],
  );
  const [selectedId, setSelectedId] = useState<string>(defaultRowId);

  const scoreStats = useMemo(() => {
    const scores = block.rows
      .map((r) => r.numericScore)
      .filter((s): s is number => typeof s === "number" && Number.isFinite(s));
    if (scores.length === 0) return null;
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const best = block.higherIsBetter ? max : min;
    return { min, max, best, count: scores.length };
  }, [block.higherIsBetter, block.rows]);

  const selectedRow =
    block.rows.find((r) => r.id === selectedId) ?? block.rows[0];

  function getRelativePct(score: number): number {
    if (!scoreStats) return 0;
    const { min, max, best } = scoreStats;
    if (block.higherIsBetter) {
      if (min >= 0 && best > 0) {
        return Math.max(0, Math.min(100, (score / best) * 100));
      }
      if (max === min) return 100;
      return Math.max(4, Math.min(100, ((score - min) / (max - min)) * 100));
    }
    // Lower is better (e.g., error rate, perplexity, latency)
    if (best > 0 && score > 0) {
      return Math.max(4, Math.min(100, (best / score) * 100));
    }
    if (max === min) return 100;
    return Math.max(4, Math.min(100, ((max - score) / (max - min)) * 100));
  }

  function formatDelta(score: number): string {
    if (!scoreStats) return "";
    const diff = score - scoreStats.best;
    if (Math.abs(diff) < 1e-6) return "Best in table";
    const unit = block.metricUnit ? ` ${block.metricUnit}` : "";
    const sign = diff > 0 ? "+" : "−";
    const abs = Math.abs(diff);
    const mag = abs >= 100 ? abs.toFixed(0) : abs >= 10 ? abs.toFixed(1) : abs.toFixed(2);
    return `${sign}${mag}${unit} vs best`;
  }

  const colAlignRight = useMemo(
    () =>
      block.columns.map((_, colIdx) => {
        const samples = block.rows
          .map((r) => r.values[colIdx]?.trim() ?? "")
          .filter(Boolean);
        if (!samples.length) return false;
        const numericCount = samples.filter((s) => NUMERIC_CELL_RE.test(s)).length;
        return numericCount / samples.length >= 0.6;
      }),
    [block.columns, block.rows],
  );

  return (
    <figure className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
            Empirical table
          </p>
          <h3 className="font-editorial mt-1 text-[22px] font-medium leading-snug tracking-[-0.015em] text-[#18181B]">
            {block.title}
          </h3>
          <p className="mt-1 max-w-[66ch] text-[13.5px] leading-relaxed text-[#71717A]">
            {block.caption}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="text-[10.5px] text-[#71717A]">
            {block.metricLabel} ·{" "}
            {block.higherIsBetter ? "higher is better" : "lower is better"}
          </span>
          {block.page && onOpenPage && (
            <button
              type="button"
              onClick={() => onOpenPage(block.page!)}
              aria-label={`Open table source on page ${block.page}`}
              className="font-mono-num border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
            >
              p.{block.page} ↗
            </button>
          )}
        </div>
      </div>

      {/* Booktabs journal table: horizontal hairlines only, zero vertical gridlines */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border-t-2 border-b-2 border-[#18181B]/80 text-left">
          <thead>
            <tr className="border-b border-[#18181B]/25">
              <th className="py-3 pl-3 pr-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
                Model / Variant
              </th>
              {block.columns.map((col, i) => (
                <th
                  key={`${col}-${i}`}
                  className={`py-3 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#52525B] ${
                    colAlignRight[i] ? "text-right" : "text-left"
                  }`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => {
              const isSelected = selectedRow?.id === row.id;
              return (
                <tr
                  key={row.id}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => setSelectedId(row.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(row.id);
                    }
                  }}
                  className={`cursor-pointer border-b border-[#E7E3DA] last:border-b-0 transition outline-none focus-visible:bg-[#F4F1EA] ${
                    isSelected
                      ? "bg-[#F4F1EA]/85 shadow-[inset_3px_0_0_0_#0F766E]"
                      : "hover:bg-[#FAF9F6]"
                  }`}
                >
                  <td className="py-3 pl-3.5 pr-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {row.highlight && (
                        <Star
                          aria-label="Highlighted result"
                          className="h-3 w-3 shrink-0 fill-[#D97706] text-[#D97706]"
                        />
                      )}
                      <span
                        className={`text-[13.5px] ${
                          row.highlight || isSelected
                            ? "font-semibold text-[#18181B]"
                            : "font-medium text-[#27272A]"
                        }`}
                      >
                        {row.label}
                      </span>
                      {row.tag && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            row.highlight
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#EFECE4] text-[#52525B]"
                          }`}
                        >
                          {row.tag}
                        </span>
                      )}
                    </div>
                  </td>

                  {block.columns.map((_, colIdx) => {
                    const cell = row.values[colIdx] ?? "—";
                    const isNum = colAlignRight[colIdx];
                    return (
                      <td
                        key={colIdx}
                        className={`py-3 px-3 text-[13.5px] ${
                          isNum
                            ? "font-mono-num text-right text-[#18181B]"
                            : "text-[#52525B]"
                        } ${isSelected ? "font-medium" : ""}`}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected row detail + animated relative score bar */}
      <AnimatePresence mode="wait" initial={false}>
        {selectedRow && (
          <motion.div
            key={selectedRow.id}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="border-l-2 border-[#0F766E] bg-[#F4F1EA]/55 px-5 py-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {selectedRow.highlight && (
                  <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" />
                )}
                <span className="font-editorial text-[17px] font-medium text-[#18181B]">
                  {selectedRow.label}
                </span>
                {selectedRow.tag && (
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-[#71717A]">
                    · {selectedRow.tag}
                  </span>
                )}
              </div>

              {typeof selectedRow.numericScore === "number" &&
                Number.isFinite(selectedRow.numericScore) &&
                scoreStats && (
                  <div className="font-mono-num flex items-baseline gap-2 text-[12px]">
                    <span className="font-semibold text-[#0F766E]">
                      {selectedRow.numericScore}
                      {block.metricUnit ? ` ${block.metricUnit}` : ""}
                    </span>
                    <span className="text-[#71717A]">
                      {formatDelta(selectedRow.numericScore)}
                    </span>
                  </div>
                )}
            </div>

            {typeof selectedRow.numericScore === "number" &&
              Number.isFinite(selectedRow.numericScore) &&
              scoreStats && (
                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DFDACE]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${getRelativePct(selectedRow.numericScore)}%`,
                      }}
                      transition={{ duration: 0.42, ease: "easeOut" }}
                      className={`h-full rounded-full ${
                        selectedRow.highlight ? "bg-[#0F766E]" : "bg-[#0F766E]/75"
                      }`}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] text-[#71717A]">
                    <span>
                      Relative to best{" "}
                      {block.higherIsBetter ? "score" : "result (inverted scale)"}
                    </span>
                    <span className="font-mono-num">
                      {Math.round(getRelativePct(selectedRow.numericScore))}% of best
                    </span>
                  </div>
                </div>
              )}

            {selectedRow.note && (
              <p className="mt-2.5 max-w-[68ch] text-[13.5px] leading-relaxed text-[#27272A]">
                {selectedRow.note}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </figure>
  );
}
