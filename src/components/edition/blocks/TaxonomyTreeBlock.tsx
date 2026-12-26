"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight, FolderTree } from "lucide-react";
import type { TaxonomyNodeData, TaxonomyTreeBlock } from "@/lib/schemas/edition";

interface TaxonomyTreeBlockProps {
  block: TaxonomyTreeBlock;
  onOpenPage?: (page: number) => void;
}

function collectAllIds(node: TaxonomyNodeData, acc: string[] = []): string[] {
  acc.push(node.id);
  for (const ch of node.children ?? []) collectAllIds(ch, acc);
  return acc;
}

function collectDefaultExpanded(node: TaxonomyNodeData, depth = 0, acc = new Set<string>()): Set<string> {
  if (depth < 2 && node.children?.length) acc.add(node.id);
  for (const ch of node.children ?? []) collectDefaultExpanded(ch, depth + 1, acc);
  return acc;
}

function findNode(node: TaxonomyNodeData, id: string): TaxonomyNodeData | null {
  if (node.id === id) return node;
  for (const ch of node.children ?? []) {
    const found = findNode(ch, id);
    if (found) return found;
  }
  return null;
}

export function TaxonomyTreeBlockView({ block, onOpenPage }: TaxonomyTreeBlockProps) {
  const allIds = useMemo(() => collectAllIds(block.root), [block.root]);
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    collectDefaultExpanded(block.root),
  );
  const [selectedId, setSelectedId] = useState<string>(
    block.root.children?.[0]?.id ?? block.root.id,
  );

  const selected = useMemo(
    () => findNode(block.root, selectedId) ?? block.root,
    [block.root, selectedId],
  );

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderNode(node: TaxonomyNodeData, depth = 0) {
    const hasChildren = Boolean(node.children?.length);
    const isExpanded = expanded.has(node.id);
    const isSelected = selected.id === node.id;

    return (
      <div key={node.id} className={depth > 0 ? "ml-4 border-l border-[#E7E3DA] pl-3" : ""}>
        <div className="flex items-center gap-1 py-1">
          {hasChildren ? (
            <button
              type="button"
              aria-label={isExpanded ? `Collapse ${node.label}` : `Expand ${node.label}`}
              onClick={() => toggleExpand(node.id)}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#71717A] transition hover:bg-[#F4F1EA] hover:text-[#18181B]"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C7C2B6]" />
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedId(node.id);
              if (hasChildren && !isExpanded) toggleExpand(node.id);
            }}
            className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
              isSelected
                ? "bg-[#F0FDFA] font-semibold text-[#0F766E] ring-1 ring-[#0F766E]/40"
                : "text-[#18181B] hover:bg-[#F4F1EA]/70"
            }`}
          >
            <span className="truncate">{node.label}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              {node.tag && (
                <span className="rounded-full bg-white/90 px-2 py-0.5 text-[9.5px] font-medium text-[#52525B] border border-[#E7E3DA]">
                  {node.tag}
                </span>
              )}
              {hasChildren && (
                <span className="font-mono-num text-[10px] text-[#71717A]">
                  {node.children!.length}
                </span>
              )}
            </span>
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="pa-paper-shadow overflow-hidden rounded-xl border border-[#E7E3DA] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E3DA] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
            <FolderTree className="h-3.5 w-3.5" />
            <span>Interactive Taxonomy</span>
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
            onClick={() => setExpanded(new Set(allIds))}
            className="rounded-full border border-[#E7E3DA] px-2.5 py-1 text-[10.5px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={() => setExpanded(new Set([block.root.id]))}
            className="rounded-full border border-[#E7E3DA] px-2.5 py-1 text-[10.5px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
          >
            Collapse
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

      <div className="grid gap-0 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Expandable Hierarchy Tree */}
        <div className="max-h-[420px] overflow-y-auto border-b border-[#E7E3DA] bg-[#FAF9F6] p-4 lg:border-b-0 lg:border-r">
          {renderNode(block.root, 0)}
        </div>

        {/* Selected Node Detail Inspector */}
        <div className="bg-white p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={selected.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-editorial text-xl font-medium text-[#18181B]">
                  {selected.label}
                </h4>
                {selected.tag && (
                  <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0F766E]">
                    {selected.tag}
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-[#3F3F46]">
                {selected.summary}
              </p>

              {selected.details && (
                <p className="text-xs leading-relaxed text-[#52525B]">
                  {selected.details}
                </p>
              )}

              {selected.examples && selected.examples.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                    Examples in paper
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.examples.map((ex) => (
                      <span
                        key={ex}
                        className="rounded-md border border-[#E7E3DA] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#18181B]"
                      >
                        {ex}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(selected.pros || selected.cons) && (
                <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                  {selected.pros && (
                    <div className="rounded-lg bg-[#F0FDFA] px-3 py-2 text-xs text-[#115E59]">
                      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em]">
                        Strength
                      </span>
                      <span className="mt-0.5 block leading-relaxed">{selected.pros}</span>
                    </div>
                  )}
                  {selected.cons && (
                    <div className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em]">
                        Trade-off
                      </span>
                      <span className="mt-0.5 block leading-relaxed">{selected.cons}</span>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
