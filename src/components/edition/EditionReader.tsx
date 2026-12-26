"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  FileText,
  Volume2,
  BookOpen,
  Sparkles,
  Loader2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Download,
  Presentation,
  FileCode2,
  Printer,
  Braces,
  StickyNote,
} from "lucide-react";
import { AuthStatusLink } from "@/components/auth/AuthStatusLink";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";
import { MarginNotesPanel } from "@/components/edition/MarginNotesPanel";
import {
  buildEditionHtml,
  buildEditionJson,
  buildEditionMarkdown,
  exportEditionToPptx,
  safeExportSlug,
  triggerFileDownload,
  type ExportFormat,
} from "@/lib/export/edition-export";
import type {
  DepthMode,
  EditionSection,
  InteractiveBlock,
  InteractiveEdition,
} from "@/lib/schemas/edition";
import { NarrationBar } from "@/components/voice/NarrationBar";
import { PdfPeekDrawer } from "@/components/edition/PdfPeekDrawer";
import { ProseBlock } from "@/components/edition/blocks/ProseBlock";
import { SymbolEquationBlock } from "@/components/edition/blocks/SymbolEquationBlock";
import { ScrubbableProseBlock } from "@/components/edition/blocks/ScrubbableProseBlock";
import { StepWalkthroughBlock } from "@/components/edition/blocks/StepWalkthroughBlock";
import { ConceptDiagramBlock } from "@/components/edition/blocks/ConceptDiagramBlock";
import { FlowchartBlockView } from "@/components/edition/blocks/FlowchartBlock";
import { TaxonomyTreeBlockView } from "@/components/edition/blocks/TaxonomyTreeBlock";
import { InteractiveVisualBlockView } from "@/components/edition/blocks/InteractiveVisualBlock";
import { TableExplorerBlock } from "@/components/edition/blocks/TableExplorerBlock";
import { PredictCheckBlock } from "@/components/edition/blocks/PredictCheckBlock";
import { EmbeddedSimBlock } from "@/components/edition/blocks/EmbeddedSimBlock";

export interface ReadingProgressSnapshot {
  activeSectionId: string;
  completedSections: string[];
  scrollPct: number;
  depthMode: DepthMode;
}

interface EditionReaderProps {
  edition: InteractiveEdition;
  cloudEditionId?: string;
  pdfBytes: ArrayBuffer | null;
  pdfLoading?: boolean;
  pdfError?: string | null;
  onRetryPdf?: () => void;
  initialActiveSectionId?: string;
  initialDepth?: DepthMode;
  initialReadSections?: string[];
  onProgressChange?: (snapshot: ReadingProgressSnapshot) => void;
  extraHeaderActions?: React.ReactNode;
  onGenerateSection?: (sectionId: string) => Promise<void>;
  onTransformAll?: () => void;
  transformingAll?: boolean;
  onStopTransformAll?: () => void;
  generatingSectionId?: string | null;
  generatingSectionIds?: string[];
  sectionErrors?: Record<string, string>;
}

const EXPORT_OPTIONS: Array<{
  id: ExportFormat;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "pptx", label: "PowerPoint (.pptx)", desc: "Editable deck, exact copy", icon: Presentation },
  { id: "html", label: "Web Edition (.html)", desc: "Standalone offline file", icon: FileCode2 },
  { id: "md", label: "Markdown (.md)", desc: "Clean text + LaTeX", icon: FileText },
  { id: "print", label: "Print / PDF", desc: "Formatted print layout", icon: Printer },
  { id: "json", label: "Edition Data (.json)", desc: "Structured lossless copy", icon: Braces },
];

const DEPTH_OPTIONS: Array<{ id: DepthMode; label: string }> = [
  { id: "intuition", label: "Intuition" },
  { id: "standard", label: "Standard" },
  { id: "deep", label: "Deep Math" },
];

export function EditionReader({
  edition,
  cloudEditionId,
  pdfBytes,
  pdfLoading = false,
  pdfError = null,
  onRetryPdf,
  initialActiveSectionId,
  initialDepth = "standard",
  initialReadSections,
  onProgressChange,
  extraHeaderActions,
  onGenerateSection,
  onTransformAll,
  transformingAll = false,
  onStopTransformAll,
  generatingSectionId = null,
  generatingSectionIds = [],
  sectionErrors = {},
}: EditionReaderProps) {
  const activeGenerating = new Set<string>(
    generatingSectionIds.length > 0
      ? generatingSectionIds
      : generatingSectionId
        ? [generatingSectionId]
        : [],
  );
  const allChaptersReady =
    edition.sections.length > 0 &&
    edition.sections.every((s) => s.blocks.length > 0);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollRef = useRef(false);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen]);

  async function handleExport(format: ExportFormat) {
    setExportMenuOpen(false);
    setExportNote(null);
    setExportingFormat(format);
    const base = safeExportSlug(edition.meta.title);
    try {
      if (format === "pptx") {
        const fileName = await exportEditionToPptx(edition, depth);
        setExportNote(`Saved ${fileName}`);
      } else if (format === "html") {
        const fileName = `${base}-${depth}.html`;
        triggerFileDownload(buildEditionHtml(edition, depth), fileName, "text/html;charset=utf-8");
        setExportNote(`Saved ${fileName}`);
      } else if (format === "md") {
        const fileName = `${base}-${depth}.md`;
        triggerFileDownload(buildEditionMarkdown(edition, depth), fileName, "text/markdown;charset=utf-8");
        setExportNote(`Saved ${fileName}`);
      } else if (format === "json") {
        const fileName = `${base}.json`;
        triggerFileDownload(buildEditionJson(edition), fileName, "application/json;charset=utf-8");
        setExportNote(`Saved ${fileName}`);
      } else if (format === "print") {
        window.print();
      }
    } catch {
      setExportNote("Export failed — please try again.");
    } finally {
      setExportingFormat(null);
    }
  }
  const [depth, setDepth] = useState<DepthMode>(initialDepth);
  const [activeSectionId, setActiveSectionId] = useState(
    initialActiveSectionId || edition.sections[0]?.id || "",
  );
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekPage, setPeekPage] = useState(1);
  const [showNarration, setShowNarration] = useState(false);
  const [narrateSeq, setNarrateSeq] = useState(0);
  const [readSet, setReadSet] = useState<Set<string>>(
    () =>
      new Set(
        initialReadSections && initialReadSections.length > 0
          ? initialReadSections
          : [edition.sections[0]?.id ?? ""],
      ),
  );

  // Resume saved chapter once when opening from My Library
  useEffect(() => {
    if (restoredScrollRef.current || !initialActiveSectionId) return;
    restoredScrollRef.current = true;
    const el = document.getElementById(`section-${initialActiveSectionId}`);
    if (el) {
      window.setTimeout(() => el.scrollIntoView({ behavior: "auto", block: "start" }), 120);
    }
  }, [initialActiveSectionId]);

  // Scroll spy for sticky left chapter rail (tracks every chapter accurately)
  useEffect(() => {
    let rafId = 0;
    const updateActive = () => {
      const marker = window.innerHeight * 0.32;
      let current = edition.sections[0]?.id ?? "";
      for (const sec of edition.sections) {
        const el = document.getElementById(`section-${sec.id}`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= marker) current = sec.id;
      }
      if (current) {
        setActiveSectionId(current);
        setReadSet((prev) => {
          if (prev.has(current)) return prev;
          const next = new Set(prev);
          next.add(current);
          return next;
        });
      }
    };
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateActive();
      });
    };
    updateActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [edition.sections]);

  const activeSection: EditionSection | undefined =
    edition.sections.find((s) => s.id === activeSectionId) ?? edition.sections[0];
  const activeIdx = edition.sections.findIndex((s) => s.id === activeSection?.id);
  const totalReadPct = Math.round(
    (readSet.size / Math.max(1, edition.sections.length)) * 100,
  );

  // Emit reading progress snapshots when connected to cloud persistence
  useEffect(() => {
    if (!onProgressChange || !activeSectionId) return;
    onProgressChange({
      activeSectionId,
      completedSections: Array.from(readSet).filter(Boolean),
      scrollPct: totalReadPct,
      depthMode: depth,
    });
  }, [onProgressChange, activeSectionId, readSet, totalReadPct, depth]);

  function openSourcePage(page: number) {
    setPeekPage(page);
    setPeekOpen(true);
  }

  function renderBlock(block: InteractiveBlock) {
    switch (block.type) {
      case "prose":
        return (
          <ProseBlock
            key={block.id}
            block={block}
            depth={depth}
            onOpenPage={openSourcePage}
          />
        );
      case "symbol_equation":
        return (
          <SymbolEquationBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "scrubbable_prose":
        return (
          <ScrubbableProseBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "step_walkthrough":
        return (
          <StepWalkthroughBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "concept_diagram":
        return (
          <ConceptDiagramBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "flowchart":
        return (
          <FlowchartBlockView
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "taxonomy_tree":
        return (
          <TaxonomyTreeBlockView
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "interactive_visual":
        return (
          <InteractiveVisualBlockView
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "table_explorer":
        return (
          <TableExplorerBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "predict_check":
        return (
          <PredictCheckBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
      case "embedded_sim":
        return (
          <EmbeddedSimBlock
            key={block.id}
            block={block}
            onOpenPage={openSourcePage}
          />
        );
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      {/* Refined sticky top reading bar */}
      <header className="sticky top-0 z-30 border-b border-[#E7E3DA] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-2 text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <PaperAliveLogo size={22} />
              <span className="hidden sm:inline">Library</span>
            </Link>
            <span className="h-3.5 w-px shrink-0 bg-[#DFDACE]" />
            <span className="font-editorial truncate text-[15px] font-medium text-[#18181B]">
              {edition.meta.title}
            </span>
          </div>

          {/* Global Reading Depth Switch */}
          <div className="hidden shrink-0 items-center gap-0.5 rounded-full border border-[#E7E3DA] bg-white p-1 md:flex">
            {DEPTH_OPTIONS.map((opt) => {
              const active = depth === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDepth(opt.id)}
                  className={`relative whitespace-nowrap rounded-full px-3.5 py-1 text-[11px] font-medium transition ${
                    active ? "text-white" : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="depth-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#18181B]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {extraHeaderActions}
            {cloudEditionId && (
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-3 py-1.5 text-[11px] font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
              >
                <StickyNote className="h-3.5 w-3.5 text-[#0F766E]" />
                <span className="hidden sm:inline">Notes</span>
              </button>
            )}
            <AuthStatusLink compact />
            {allChaptersReady && (
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void handleExport("pptx")}
                aria-label="Export PowerPoint"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E] lg:hidden"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowNarration(true);
                setNarrateSeq((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-3 py-1.5 text-[11px] font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#0F766E]" />
              <span className="hidden sm:inline">Listen</span>
            </button>
            <button
              type="button"
              onClick={() => openSourcePage(activeSection?.pageStart ?? 1)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#0F766E]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Source PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Depth Selector */}
      <div className="flex justify-center border-b border-[#E7E3DA] bg-white/60 px-4 py-2 md:hidden">
        <div className="inline-flex rounded-full border border-[#E7E3DA] bg-white p-0.5">
          {DEPTH_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDepth(opt.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                depth === opt.id ? "bg-[#18181B] text-white" : "text-[#52525B]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Editorial 3-column canvas: Left Chapter Rail · Center Essay · Right Margin Notes */}
      <div className="mx-auto grid max-w-[1480px] grid-cols-1 gap-10 px-5 pb-28 pt-10 sm:px-8 lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,820px)_240px] xl:justify-between">
        {/* Left Sticky Chapter Progress Rail */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <div>
              <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
                <span>Contents</span>
                <span className="font-mono-num">{totalReadPct}%</span>
              </div>
              <div className="mt-2 h-0.5 w-full overflow-hidden rounded-full bg-[#E7E3DA]">
                <div
                  className="h-full bg-[#0F766E] transition-all duration-500"
                  style={{ width: `${totalReadPct}%` }}
                />
              </div>
            </div>

            <nav aria-label="Paper sections" className="space-y-1">
              {edition.sections.map((sec) => {
                const isActive = sec.id === activeSectionId;
                const isLoaded = sec.blocks.length > 0;
                return (
                  <a
                    key={sec.id}
                    href={`#section-${sec.id}`}
                    className={`group flex items-baseline gap-2.5 border-l-2 py-1.5 pl-3 text-xs transition ${
                      isActive
                        ? "border-[#0F766E] font-medium text-[#18181B]"
                        : "border-transparent text-[#71717A] hover:border-[#D4D0C6] hover:text-[#18181B]"
                    }`}
                  >
                    <span className="font-mono-num text-[10px] opacity-70">
                      {sec.number.padStart(2, "0")}
                    </span>
                    <span className="line-clamp-2 leading-snug">
                      {sec.title}
                      {!isLoaded && onGenerateSection && (
                        <span className="ml-1 inline-block text-[10px] text-[#0F766E]">
                          ·
                        </span>
                      )}
                    </span>
                  </a>
                );
              })}
            </nav>

            <div className="border-t border-[#E7E3DA] pt-4 text-[11px] leading-relaxed text-[#71717A]">
              <p className="font-medium text-[#52525B]">Interactive Edition</p>
              <p className="mt-0.5">
                {edition.meta.pageCount} original pages · {edition.sections.length} chapters
              </p>

              {/* Same action slot seamlessly transitions from Transform all chapters -> Export edition */}
              {!allChaptersReady && onTransformAll && (
                <button
                  type="button"
                  onClick={transformingAll ? onStopTransformAll : onTransformAll}
                  className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                    transformingAll
                      ? "border border-[#E7E3DA] bg-white text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      : "bg-[#0F766E] text-white hover:bg-[#0D5F59]"
                  }`}
                >
                  {transformingAll ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>
                        Stop ({edition.sections.filter((s) => s.blocks.length > 0).length}/
                        {edition.sections.length}
                        {activeGenerating.size > 0 ? ` · ${activeGenerating.size} live` : ""})
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      <span>Transform all chapters</span>
                    </>
                  )}
                </button>
              )}

              {allChaptersReady && (
                <div ref={exportMenuRef} className="relative mt-3">
                  <button
                    type="button"
                    aria-expanded={exportMenuOpen}
                    disabled={exportingFormat !== null}
                    onClick={() => setExportMenuOpen((open) => !open)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#0F766E] disabled:opacity-60"
                  >
                    {exportingFormat ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Exporting .{exportingFormat}…</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3 w-3" />
                        <span>Export edition</span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${exportMenuOpen ? "rotate-180" : ""}`}
                        />
                      </>
                    )}
                  </button>

                  {exportMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Export edition formats"
                      className="pa-paper-shadow absolute bottom-full left-0 right-0 z-40 mb-2 overflow-hidden rounded-xl border border-[#E7E3DA] bg-white py-1"
                    >
                      {EXPORT_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExport(opt.id)}
                            className="flex w-full items-start gap-2.5 px-3 py-1.5 text-left transition hover:bg-[#F4F1EA]"
                          >
                            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-[#18181B]">
                                {opt.label}
                              </p>
                              <p className="text-[10px] text-[#71717A]">{opt.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {exportNote && (
                    <p className="mt-2 truncate text-[10px] text-[#0F766E]" title={exportNote}>
                      {exportNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Center Living Paper Column */}
        <main className="min-w-0">
          {/* Prestige Paper Frontispiece */}
          <motion.header
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="border-b border-[#E7E3DA] pb-12"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#0F766E]">
              <span>{edition.meta.domainLabel}</span>
              <span className="text-[#C7C2B6]">·</span>
              <span className="text-[#71717A]">{edition.meta.venueOrYear}</span>
              {edition.arxivId && (
                <>
                  <span className="text-[#C7C2B6]">·</span>
                  <span className="font-mono-num lowercase tracking-normal text-[#71717A]">
                    arXiv:{edition.arxivId}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-editorial mt-5 text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-[#18181B] sm:text-[52px]">
              {edition.meta.title}
            </h1>

            {edition.meta.subtitle && (
              <p className="font-editorial mt-4 text-xl italic leading-relaxed text-[#52525B]">
                {edition.meta.subtitle}
              </p>
            )}

            <p className="mt-6 text-xs leading-relaxed text-[#71717A]">
              {edition.meta.authors}
            </p>

            <div className="mt-8 grid gap-6 border-t border-[#E7E3DA] pt-6 sm:grid-cols-[1fr_auto]">
              <p className="text-[15px] leading-relaxed text-[#3F3F46]">
                {edition.meta.abstractHook}
              </p>
              <button
                type="button"
                onClick={() => openSourcePage(1)}
                className="inline-flex h-fit shrink-0 items-center gap-1.5 border-b border-[#0F766E] pb-0.5 text-xs font-medium text-[#0F766E] transition hover:opacity-75"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Inspect page 1
              </button>
            </div>
          </motion.header>

          {/* All Sections — Full Paper */}
          <div className="divide-y divide-[#E7E3DA]">
            {edition.sections.map((section, idx) => (
              <motion.section
                key={section.id}
                id={`section-${section.id}`}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.08 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="scroll-mt-24 py-14"
              >
                {/* Section Folio Header */}
                <div className="mb-8 flex items-baseline justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.14em] text-[#71717A]">
                      <span className="font-mono-num font-semibold text-[#0F766E]">
                        § {section.number}
                      </span>
                      {section.kicker && <span>{section.kicker}</span>}
                    </div>
                    <h2 className="font-editorial mt-2 text-3xl font-medium tracking-[-0.015em] text-[#18181B] sm:text-[34px]">
                      {section.title}
                    </h2>
                    <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-[#71717A]">
                      {section.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openSourcePage(section.pageStart)}
                    className="font-mono-num shrink-0 rounded-full border border-[#E7E3DA] bg-white px-2.5 py-1 text-[10px] text-[#52525B] transition hover:border-[#D97706] hover:text-[#B45309]"
                  >
                    p.{section.pageStart}
                    {section.pageEnd > section.pageStart ? `–${section.pageEnd}` : ""} ↗
                  </button>
                </div>

                {/* Blocks or On-Demand Generate Trigger (for live uploaded papers) */}
                {section.blocks.length > 0 ? (
                  <div className="space-y-9">
                    {section.blocks.map((block) => renderBlock(block))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#D6D1C4] bg-[#F4F1EA]/60 px-6 py-10 text-center">
                    <Sparkles className="mx-auto h-5 w-5 text-[#0F766E]" />
                    <p className="font-editorial mt-3 text-lg text-[#18181B]">
                      Interactive chapter ready to transform
                    </p>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#52525B]">
                      Transforms pages {section.pageStart}–{section.pageEnd} into interactive equations, step walkthroughs, and tables.
                    </p>
                    {onGenerateSection && (
                      <button
                        type="button"
                        disabled={activeGenerating.has(section.id)}
                        onClick={() => void onGenerateSection(section.id)}
                        className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0F766E] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#0D5F59] disabled:opacity-50"
                      >
                        {activeGenerating.has(section.id) ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Transforming chapter…
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Transform Chapter {section.number}
                          </>
                        )}
                      </button>
                    )}
                    {sectionErrors[section.id] && !activeGenerating.has(section.id) && (
                      <p className="mx-auto mt-3 max-w-lg text-xs text-[#DC2626]">
                        {sectionErrors[section.id]}
                      </p>
                    )}
                  </div>
                )}

                {/* Subtle prev / next flow at chapter foot */}
                {idx === edition.sections.length - 1 && (
                  <div className="mt-14 flex items-center justify-between border-t border-[#E7E3DA] pt-8">
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#18181B]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Back to Library
                    </Link>
                    <span className="font-editorial text-sm italic text-[#71717A]">
                      End of Interactive Edition — {edition.meta.title}
                    </span>
                  </div>
                )}
              </motion.section>
            ))}
          </div>

          {/* Mobile Quick Jump Footer */}
          {activeSection && edition.sections[activeIdx + 1] && (
            <div className="mt-6 flex justify-end lg:hidden">
              <a
                href={`#section-${edition.sections[activeIdx + 1].id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-4 py-2 text-xs font-medium text-[#18181B]"
              >
                Next: {edition.sections[activeIdx + 1].title}
                <ChevronRight className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </main>

        {/* Right Tufte Glossary Rail */}
        <aside className="hidden xl:block">
          {edition.glossary.length > 0 && (
            <div className="sticky top-24 space-y-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
                Margin Glossary
              </p>
              <div className="space-y-4 border-l border-[#E7E3DA] pl-4">
                {edition.glossary.slice(0, 7).map((g) => (
                  <div key={g.term} className="space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-editorial text-[13px] font-medium text-[#18181B]">
                        {g.term}
                      </span>
                      {g.page && (
                        <button
                          type="button"
                          onClick={() => openSourcePage(g.page!)}
                          className="font-mono-num text-[10px] text-[#B45309] hover:underline"
                        >
                          p.{g.page}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#52525B]">
                      {g.shortDef}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Floating narration caption bar (only visible when requested) */}
      {showNarration && activeSection && (
        <div className="no-print fixed inset-x-0 bottom-4 z-30 mx-auto max-w-2xl px-4">
          <div className="pa-paper-shadow overflow-hidden rounded-xl border border-[#E7E3DA] bg-white">
            <NarrationBar
              visible={showNarration}
              captionText={`${activeSection.title}: ${activeSection.summary}`}
              spokenText={`${activeSection.title}. ${activeSection.summary}`}
              showcaseKey={`${edition.id}-${activeSection.id}`}
              autoTriggerKey={String(narrateSeq)}
              onClose={() => setShowNarration(false)}
            />
          </div>
        </div>
      )}

      {/* Calm slide-over PDF Peek Drawer */}
      <PdfPeekDrawer
        open={peekOpen}
        page={peekPage}
        title={edition.meta.title}
        arxivId={edition.arxivId}
        pdfBytes={pdfBytes}
        isLoading={pdfLoading}
        error={pdfError}
        onRetry={onRetryPdf ?? (() => {})}
        onClose={() => setPeekOpen(false)}
      />

      {cloudEditionId && (
        <MarginNotesPanel
          open={notesOpen}
          editionId={cloudEditionId}
          activeSectionId={activeSection?.id ?? ""}
          activeSectionTitle={activeSection?.title ?? ""}
          activePage={activeSection?.pageStart ?? 1}
          onClose={() => setNotesOpen(false)}
          onJumpPage={(p) => {
            setNotesOpen(false);
            openSourcePage(p);
          }}
        />
      )}
    </div>
  );
}
