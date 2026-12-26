"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { InteractiveEdition } from "@/lib/schemas/edition";
import { EditionReader } from "@/components/edition/EditionReader";

export function ShareEditionClient({ edition }: { edition: InteractiveEdition }) {
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const loadPdf = useCallback(async () => {
    if (!edition.arxivId) return;
    setPdfLoading(true);
    setPdfError(null);
    try {
      const res = await fetch(`/api/fetch-arxiv?id=${encodeURIComponent(edition.arxivId)}`);
      if (!res.ok) throw new Error("Could not load source PDF.");
      setPdfBytes(await res.arrayBuffer());
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Source PDF unavailable.");
    } finally {
      setPdfLoading(false);
    }
  }, [edition.arxivId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPdf(), 0);
    return () => window.clearTimeout(t);
  }, [loadPdf]);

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
