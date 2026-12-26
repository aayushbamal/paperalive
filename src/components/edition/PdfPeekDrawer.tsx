"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { X, FileText, ExternalLink } from "lucide-react";

const PDFViewer = dynamic(
  () => import("@/components/pdf/PDFViewer").then((m) => m.PDFViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-[#F4F1EA] text-xs text-[#52525B]">
        Preparing PDF viewer…
      </div>
    ),
  },
);

interface PdfPeekDrawerProps {
  open: boolean;
  page: number;
  title: string;
  arxivId?: string;
  pdfBytes: ArrayBuffer | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}

export function PdfPeekDrawer({
  open,
  page,
  title,
  arxivId,
  pdfBytes,
  isLoading,
  error,
  onRetry,
  onClose,
}: PdfPeekDrawerProps) {
  const [overridePage, setOverridePage] = useState<{ base: number; value: number } | null>(null);
  const visiblePage = overridePage && overridePage.base === page ? overridePage.value : page;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="no-print fixed inset-0 z-40 bg-[#18181B]/25 backdrop-blur-[2px]"
          />
          <motion.aside
            key="sheet"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Original PDF source drawer"
            className="no-print fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-[#E7E3DA] bg-[#FAF9F6] shadow-2xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E3DA] bg-white px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-[#0F766E]" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#18181B]">
                    {title}
                  </p>
                  <p className="font-mono-num text-[11px] text-[#71717A]">
                    Original PDF · Page {visiblePage}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {arxivId && (
                  <a
                    href={`https://arxiv.org/pdf/${arxivId}.pdf#page=${visiblePage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E7E3DA] px-3 py-1 text-[11px] font-medium text-[#52525B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
                  >
                    arXiv
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close PDF drawer"
                  className="rounded-full p-1.5 text-[#52525B] transition hover:bg-[#F4F1EA] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">
              <PDFViewer
                pdfBytes={pdfBytes}
                isLoadingPdf={isLoading}
                pdfError={error}
                onRetryPdf={onRetry}
                sourceLabel={title}
                anchors={[]}
                activeAnchorIds={[]}
                initialPage={page}
                onPageChange={(p) => setOverridePage({ base: page, value: p })}
              />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
