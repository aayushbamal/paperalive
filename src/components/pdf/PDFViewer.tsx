"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  /** Explicit opening page (for peek mode without fake anchors). */
  initialPage?: number;
  onPageChange?: (page: number) => void;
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
  initialPage,
  onPageChange,
  onHighlightClick,
}: PDFViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(() =>
    typeof initialPage === "number" && initialPage >= 1 ? initialPage : 1,
  );
  const [scale, setScale] = useState(1.0);
  const [userZoomed, setUserZoomed] = useState(false);
  const [pageBaseSize, setPageBaseSize] = useState<{ width: number; height: number } | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [spans, setSpans] = useState<TextSpanInput[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);

  const lastAnchorKeyRef = useRef<string>("");
  const lastInitialPageRef = useRef<number | undefined>(undefined);

  // Notify parent when displayed page changes
  useEffect(() => {
    onPageChange?.(currentPage);
  }, [currentPage, onPageChange]);

  // Track scroll container width reliably (including after drawer slide animation)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 120) setContainerWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdfBytes, isLoadingPdf, pdfError]);

  // Load PDF document when bytes arrive
  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!pdfBytes) {
        await Promise.resolve();
        if (!cancelled) {
          setPdfDoc(null);
          setNumPages(0);
          setPageBaseSize(null);
        }
        return;
      }
      await Promise.resolve();
      if (cancelled) return;
      setRenderError(null);
      setUserZoomed(false);

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const copy = pdfBytes.slice(0);
        const doc = await pdfjs.getDocument({ data: new Uint8Array(copy) }).promise;
        if (cancelled) {
          void (doc as { destroy?: () => Promise<void> }).destroy?.();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const startPage =
          typeof initialPage === "number" && initialPage >= 1
            ? Math.min(doc.numPages, Math.round(initialPage))
            : 1;
        setCurrentPage(startPage);
        lastInitialPageRef.current = initialPage;

        try {
          const p = await doc.getPage(startPage);
          const vp = p.getViewport({ scale: 1 });
          if (!cancelled && vp.width > 0 && vp.height > 0) {
            setPageBaseSize({ width: vp.width, height: vp.height });
          }
        } catch {
          // Will compute on first render
        }
      } catch {
        if (!cancelled) {
          setPdfDoc(null);
          setRenderError("Could not parse this PDF document.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Intentionally only reload PDF when bytes change (not on page jumps)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfBytes]);

  // Sync explicit initialPage prop when caller requests a different page (without snapping back on Next/Prev!)
  useEffect(() => {
    if (!numPages || typeof initialPage !== "number") return;
    if (lastInitialPageRef.current === initialPage) return;
    lastInitialPageRef.current = initialPage;
    const clamped = Math.max(1, Math.min(numPages, Math.round(initialPage)));
    setCurrentPage(clamped);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [initialPage, numPages]);

  // Auto-fit PDF cleanly to container width until user manually zooms
  useEffect(() => {
    if (userZoomed || !pageBaseSize?.width || containerWidth < 180) return;
    const fit = Math.max(0.55, Math.min(1.4, (containerWidth - 36) / pageBaseSize.width));
    const rounded = Number(fit.toFixed(2));
    if (Math.abs(rounded - scale) < 0.02) return;
    const t = window.setTimeout(() => setScale(rounded), 0);
    return () => window.clearTimeout(t);
  }, [containerWidth, pageBaseSize, userZoomed, scale]);

  // Jump once when activeAnchorIds changes (never trap user on manual Next/Prev clicks)
  useEffect(() => {
    if (!activeAnchorIds.length || !numPages) return;
    const key = activeAnchorIds.join("|");
    if (key === lastAnchorKeyRef.current) return;
    lastAnchorKeyRef.current = key;
    const target = anchors.find((a) => activeAnchorIds.includes(a.id));
    if (target && target.page >= 1 && target.page <= numPages) {
      const t = window.setTimeout(() => setCurrentPage(target.page), 0);
      return () => window.clearTimeout(t);
    }
  }, [activeAnchorIds, anchors, numPages]);

  // Render current page canvas + text layer with proper cancellation to prevent canvas races
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !textLayerRef.current) return;
    let cancelled = false;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;
    let textLayerTask: { cancel?: () => void; render: () => Promise<void> } | null = null;

    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const page = await pdfDoc.getPage(currentPage);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      setPageBaseSize((prev) =>
        prev &&
        Math.abs(prev.width - baseViewport.width) < 1 &&
        Math.abs(prev.height - baseViewport.height) < 1
          ? prev
          : { width: baseViewport.width, height: baseViewport.height },
      );

      const canvas = canvasRef.current;
      const textLayerDiv = textLayerRef.current;
      if (!canvas || !textLayerDiv) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.ceil(viewport.width);
      const cssH = Math.ceil(viewport.height);
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cssW, cssH);

      const task = page.render({ canvasContext: ctx, viewport });
      renderTask = task;
      await task.promise;
      if (cancelled) return;

      // Clear and size textLayer using pdf.js v4/v5/v6 CSS variables
      textLayerDiv.replaceChildren();
      textLayerDiv.style.width = `${cssW}px`;
      textLayerDiv.style.height = `${cssH}px`;
      textLayerDiv.style.setProperty("--scale-factor", String(scale));
      textLayerDiv.style.setProperty("--total-scale-factor", String(scale));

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
      setRenderError(null);

      const TextLayerCtor = (pdfjs as unknown as {
        TextLayer?: new (params: {
          textContentSource: unknown;
          container: HTMLElement;
          viewport: unknown;
        }) => { render: () => Promise<void>; cancel?: () => void };
      }).TextLayer;
      if (TextLayerCtor) {
        textLayerTask = new TextLayerCtor({
          textContentSource: textContent,
          container: textLayerDiv,
          viewport,
        });
        await textLayerTask.render();
      }
    })().catch((err: unknown) => {
      // Ignore canceled render races cleanly; surface real failures
      const name = (err as { name?: string })?.name;
      if (cancelled || name === "RenderingCancelledException") return;
      setRenderError("Could not render this page.");
    });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // Ignore cancel races
      }
      try {
        textLayerTask?.cancel?.();
      } catch {
        // Ignore cancel races
      }
    };
  }, [pdfDoc, currentPage, scale]);

  // Compute highlight boxes purely via useMemo (no cascading setState in effects)
  const { overlays, approxNote } = useMemo(() => {
    if (!spans.length || !anchors.length || !pageBaseSize) {
      return { overlays: [] as ActiveOverlay[], approxNote: null as string | null };
    }
    const pageAnchors = anchors.filter((a) => a.page === currentPage);
    const nextOverlays: ActiveOverlay[] = [];
    let missingActive: SourceAnchor | null = null;

    for (const anchor of pageAnchors) {
      const res = matchQuoteToSpans(anchor.quote, anchor.page, spans, pageBaseSize.height);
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

    return {
      overlays: nextOverlays,
      approxNote: missingActive
        ? `Page ${missingActive.page} (approximate reference — "${missingActive.shortLabel}")`
        : null,
    };
  }, [spans, anchors, currentPage, pageBaseSize, activeAnchorIds]);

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

  if (!pdfBytes || pdfError || renderError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#F4F3EF] p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E4E4E7] bg-white">
          <FileText className="h-5 w-5 text-[#52525B]" />
        </div>
        <div className="max-w-sm space-y-1">
          <p className="text-sm font-medium text-[#18181B]">
            {pdfError || renderError ? "Couldn't display the PDF right now" : "PDF preview unavailable"}
          </p>
          <p className="text-xs leading-relaxed text-[#52525B]">
            {pdfError ?? renderError ?? "The interactive edition still works fully offline."}
          </p>
        </div>
        {onRetryPdf && (
          <button
            type="button"
            onClick={() => {
              setRenderError(null);
              onRetryPdf();
            }}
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
        <div className="mx-4 mt-3 shrink-0 rounded-lg border border-[#F59E0B]/40 bg-[#FEF3C7] px-3 py-1.5 text-xs text-[#92400E]">
          {approxNote}
        </div>
      )}

      <div
        ref={scrollRef}
        className="pdf-stage min-h-0 flex-1 overflow-auto p-4 pb-20"
      >
        <div className="relative mx-auto w-fit overflow-hidden rounded-md border border-[#E4E4E7] bg-white shadow-sm">
          <canvas ref={canvasRef} className="block" />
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
              onClick={() => {
                setCurrentPage((p) => Math.max(1, p - 1));
                scrollRef.current?.scrollTo({ top: 0 });
              }}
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
              onClick={() => {
                setCurrentPage((p) => Math.min(numPages, p + 1));
                scrollRef.current?.scrollTo({ top: 0 });
              }}
              className="rounded-full p-1 text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B] disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-3.5 w-px bg-[#E4E4E7]" />
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => {
                setUserZoomed(true);
                setScale((s) => Math.max(0.55, Number((s - 0.15).toFixed(2))));
              }}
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
              onClick={() => {
                setUserZoomed(true);
                setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))));
              }}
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
