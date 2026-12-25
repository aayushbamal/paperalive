"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  getAnalysis,
  getLatestLocalKey,
  getPdfBytes,
  type StoredAnalysis,
} from "@/lib/cache/idb";
import { SimulationShell } from "@/components/sim/SimulationShell";

export default function LocalLabPage() {
  const [analysis, setAnalysis] = useState<StoredAnalysis | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const key = await getLatestLocalKey();
      if (!key) {
        setLoading(false);
        return;
      }
      const [stored, bytes] = await Promise.all([
        getAnalysis(key),
        getPdfBytes(key),
      ]);
      setAnalysis(stored);
      setPdfBytes(bytes);
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-xs text-[#52525B]">
        Opening your paper lab…
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <p className="text-sm font-medium text-[#18181B]">No uploaded paper found yet.</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Go back and drop a PDF or pick a showcase paper
        </Link>
      </div>
    );
  }

  return (
    <SimulationShell
      spec={analysis.spec}
      pdfBytes={pdfBytes}
      customSimHtml={analysis.customSimHtml}
    />
  );
}
