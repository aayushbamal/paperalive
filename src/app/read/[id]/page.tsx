"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getEditionById } from "@/data/editions";
import { getPdfBytes, savePdfBytes } from "@/lib/cache/idb";
import { EditionReader } from "@/components/edition/EditionReader";

export default function ReadEditionPage() {
  const params = useParams<{ id: string }>();
  const edition = getEditionById(params.id);

  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const loadPdf = useCallback(async () => {
    if (!edition?.arxivId) return;
    setPdfLoading(true);
    setPdfError(null);
    const cacheKey = `arxiv:${edition.arxivId}`;
    const cached = await getPdfBytes(cacheKey);
    if (cached) {
      setPdfBytes(cached);
      setPdfLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/fetch-arxiv?id=${encodeURIComponent(edition.arxivId)}`);
      if (!res.ok) throw new Error(`Could not fetch arXiv:${edition.arxivId}.`);
      const bytes = await res.arrayBuffer();
      await savePdfBytes(cacheKey, bytes);
      setPdfBytes(bytes);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "PDF unavailable offline.");
    } finally {
      setPdfLoading(false);
    }
  }, [edition]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPdf(), 0);
    return () => window.clearTimeout(t);
  }, [loadPdf]);

  if (!edition) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <p className="font-editorial text-xl text-[#18181B]">Edition not found.</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Return to library
        </Link>
      </div>
    );
  }

  return (
    <EditionReader
      edition={edition}
      pdfBytes={pdfBytes}
      pdfLoading={pdfLoading}
      pdfError={pdfError}
      onRetryPdf={loadPdf}
    />
  );
}
