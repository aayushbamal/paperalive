"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getShowcaseById } from "@/data/showcase";
import { getPdfBytes, savePdfBytes } from "@/lib/cache/idb";
import { SimulationShell } from "@/components/sim/SimulationShell";

export default function ShowcaseLabPage() {
  const params = useParams<{ id: string }>();
  const entry = getShowcaseById(params.id);

  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const loadPdf = useCallback(async () => {
    if (!entry) return;
    setLoadingPdf(true);
    setPdfError(null);
    const cacheKey = `arxiv:${entry.arxivId}`;
    const cached = await getPdfBytes(cacheKey);
    if (cached) {
      setPdfBytes(cached);
      setLoadingPdf(false);
      return;
    }

    try {
      const res = await fetch(`/api/fetch-arxiv?id=${encodeURIComponent(entry.arxivId)}`);
      if (!res.ok) {
        throw new Error(`Could not fetch arXiv:${entry.arxivId} right now.`);
      }
      const bytes = await res.arrayBuffer();
      await savePdfBytes(cacheKey, bytes);
      setPdfBytes(bytes);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `${err.message} You can still explore the simulation on the right.`
          : "Network unavailable — explore the simulation on the right.",
      );
    } finally {
      setLoadingPdf(false);
    }
  }, [entry]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPdf(), 0);
    return () => window.clearTimeout(t);
  }, [loadPdf]);

  if (!entry) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <p className="text-sm font-medium text-[#18181B]">Paper not found.</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Back to gallery
        </Link>
      </div>
    );
  }

  return (
    <SimulationShell
      spec={entry.spec}
      pdfBytes={pdfBytes}
      isLoadingPdf={loadingPdf}
      pdfError={pdfError}
      onRetryPdf={loadPdf}
      showcaseKey={entry.id}
    />
  );
}
