"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, FileText, RefreshCw } from "lucide-react";
import type { SourceAnchor } from "@/lib/schemas/simulation";
import {
  matchQuoteToSpans,
  type HighlightBox,
  type TextSpanInput,
} from "@/lib/pdf/quote-matcher";

interface PDFViewerProps {
  pdfBytes: ArrayBuffer | null;
  isLoadingPdf?: boolean;
  pdfError?: string | null;
  onRetryPdf?: () => void;
  sourceLabel?: string;
  anchors: SourceAnchor[];
  activeAnchorIds: string[];
  onHighlightClick?: (anchorId: string) => void;
}

interface ActiveOverlay {
  anchorId: string;
  shortLabel: string;
  boxes: HighlightBox[];
}

export function PDFViewer({
  pdfBytes,
  isLoadingPdf = false,
  pdfError = null,
  onRetryPdf,
  sourceLabel,
  anchors,
  activeAnchorIds,
  onHighlightClick,
}: PDFViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(0.88);
  const autoFittedRef = useRef(false);
  const [pageHeight, setPageHeight] = useState(792);
  const [overlays, setOverlays] = useState<ActiveOverlay[]>([]);
  const [approxNote, setApproxNote] = useState<string | null>(null);
  const [spans, setSpans] = useState<TextSpanInput[]>([]);

  // Load PDF document when bytes arrive
  useEffect(() => {
    if (!pdfBytes) {
      setPdfDoc(null);
      setNumPages(0);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const copy = pdfBytes.slice(0);
        const doc = await pdfjs.getDocument({ data: new Uint8Array(copy) }).promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        autoFittedRef.current = false;
        try {
          const p1 = await doc.getPage(1);
          const vp1 = p1.getViewport({ scale: 1 });
          const cw = scrollRef.current?.clientWidth;
          if (cw && cw > 120 && vp1.width > 0) {
            const fit = Math.max(0.68, Math.min(1.15, (cw - 44) / vp1.width));
            setScale(Number(fit.toFixed(2)));
            autoFittedRef.current = true;
          }
        } catch {
          // Keep default scale if fit measurement fails
        }
      } catch {
        if (!cancelled) setPdfDoc(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes]);

  // Jump automatically to the first active anchor's page
  useEffect(() => {
    if (!activeAnchorIds.length || !numPages) return;
    const target = anchors.find((a) => activeAnchorIds.includes(a.id));
    if (target && target.page >= 1 && target.page <= numPages && target.page !== currentPage) {
      setCurrentPage(target.page);
    }
  }, [activeAnchorIds, anchors, numPages, currentPage]);

  // Render current page canvas + text layer
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !textLayerRef.current) return;
    let cancelled = false;

    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const page = await pdfDoc.getPage(currentPage);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      setPageHeight(baseViewport.height);

      const canvas = canvasRef.current!;
      const textLayerDiv = textLayerRef.current!;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      await page.render({ canvasContext: ctx, viewport }).promise;
      if (cancelled) return;

      textLayerDiv.innerHTML = "";
      textLayerDiv.style.width = `${viewport.width}px`;
      textLayerDiv.style.height = `${viewport.height}px`;
      textLayerDiv.style.setProperty("--scale-factor", String(scale));

      const textContent = await page.getTextContent();
      if (cancelled) return;

      const extractedSpans: TextSpanInput[] = textContent.items
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((it: any) => typeof it.str === "string")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((it: any) => ({
          str: it.str,
          transform: it.transform,
          width: it.width ?? 0,
          height: it.height ?? 0,
        }));
      setSpans(extractedSpans);

      // pdf.js v4/v5/v6 TextLayer API
      const TextLayerCtor = (pdfjs as unknown as {
        TextLayer?: new (params: {
          textContentSource: unknown;
          container: HTMLElement;
          viewport: unknown;
        }) => { render: () => Promise<void> };
      }).TextLayer;
      if (TextLayerCtor) {
        const tl = new TextLayerCtor({
          textContentSource: textContent,
          container: textLayerDiv,
          viewport,
        });
        await tl.render();
      }
    })().catch(() => {
      // Ignore canceled render races cleanly
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, scale]);

  // Compute highlight boxes for anchors on the current page
  useEffect(() => {
    if (!spans.length) {
      setOverlays([]);
      setApproxNote(null);
      return;
    }
    const pageAnchors = anchors.filter((a) => a.page === currentPage);
    const nextOverlays: ActiveOverlay[] = [];
    let missingActive: SourceAnchor | null = null;

    for (const anchor of pageAnchors) {
      const res = matchQuoteToSpans(anchor.quote, anchor.page, spans, pageHeight);
      if (res.matched) {
        nextOverlays.push({
          anchorId: anchor.id,
          shortLabel: anchor.shortLabel,
          boxes: res.boxes,
        });
      } else if (activeAnchorIds.includes(anchor.id)) {
        missingActive = anchor;
      }
    }

    setOverlays(nextOverlays);
    setApproxNote(
      missingActive
        ? `Page ${missingActive.page} (approximate reference — "${missingActive.shortLabel}")`
        : null,
    );
  }, [spans, anchors, currentPage, pageHeight, activeAnchorIds]);

  // Auto-scroll to active highlight box inside scroll container
  useEffect(() => {
    if (!activeAnchorIds.length || !scrollRef.current) return;
    const hit = overlays.find((o) => activeAnchorIds.includes(o.anchorId));
    if (hit && hit.boxes[0]) {
      const y = Math.max(0, hit.boxes[0].top * scale - 120);
      scrollRef.current.scrollTo({ top: y, behavior: "smooth" });
    }
  }, [activeAnchorIds, overlays, scale]);

  if (isLoadingPdf) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#F4F3EF] p-8 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E4E4E7] border-t-[#0F766E]" />
        <p className="text-sm font-medium text-[#18181B]">Loading original paper…</p>
        {sourceLabel && <p className="text-xs text-[#52525B]">{sourceLabel}</p>}
      </div>
    );
  }

  if (!pdfBytes || pdfError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#F4F3EF] p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E4E4E7] bg-white">
          <FileText className="h-5 w-5 text-[#52525B]" />
        </div>
        <div className="max-w-sm space-y-1">
          <p className="text-sm font-medium text-[#18181B]">
            {pdfError ? "Couldn't load the PDF right now" : "PDF preview unavailable"}
          </p>
          <p className="text-xs leading-relaxed text-[#52525B]">
            {pdfError ?? "The interactive simulation on the right still works fully offline."}
          </p>
        </div>
        {onRetryPdf && (
          <button
            type="button"
            onClick={onRetryPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry loading PDF
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col bg-[#F4F3EF]">
      {approxNote && (
        <div className="mx-4 mt-3 rounded-lg border border-[#F59E0B]/40 bg-[#FEF3C7] px-3 py-1.5 text-xs text-[#92400E]">
          {approxNote}
        </div>
      )}

      <div
        ref={scrollRef}
        className="pdf-stage flex-1 overflow-auto p-4 pb-16"
      >
        <div className="relative mx-auto w-fit rounded-md border border-[#E4E4E7] bg-white shadow-sm">
          <canvas ref={canvasRef} className="block rounded-md" />
          <div
            ref={textLayerRef}
            className="textLayer pointer-events-auto absolute inset-0 overflow-hidden"
          />
          {/* Highlight overlays */}
          {overlays.map((ov) => {
            const isActive = activeAnchorIds.includes(ov.anchorId);
            return ov.boxes.map((box, idx) => (
              <button
                key={`${ov.anchorId}-${idx}`}
                type="button"
                title={ov.shortLabel}
                aria-label={`Focus control for ${ov.shortLabel}`}
                onClick={() => onHighlightClick?.(ov.anchorId)}
                className="absolute cursor-pointer rounded-sm transition-all duration-200"
                style={{
                  left: `${box.left * scale - 2}px`,
                  top: `${box.top * scale - 1}px`,
                  width: `${box.width * scale + 4}px`,
                  height: `${box.height * scale + 2}px`,
                  backgroundColor: isActive
                    ? "rgba(251, 191, 36, 0.42)"
                    : "rgba(251, 191, 36, 0.14)",
                  borderBottom: isActive
                    ? "2px solid #D97706"
                    : "1px dashed rgba(217, 119, 6, 0.45)",
                }}
              />
            ));
          })}
        </div>
      </div>

      {/* Minimal floating page & zoom pill */}
      {numPages > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-white/95 px-2.5 py-1 text-xs shadow-sm backdrop-blur">
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="rounded-full p-1 text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B] disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num min-w-[68px] text-center text-[11px] text-[#18181B]">
              {currentPage} / {numPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage >= numPages}
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              className="rounded-full p-1 text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B] disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-3.5 w-px bg-[#E4E4E7]" />
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
              className="rounded-full p-1 text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num min-w-[38px] text-center text-[11px] text-[#52525B]">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
              className="rounded-full p-1 text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
