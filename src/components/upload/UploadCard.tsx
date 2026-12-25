"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, ArrowRight, Loader2, ShieldAlert } from "lucide-react";
import { extractPdfInBrowser } from "@/lib/pdf/extract";
import {
  getAnalysis,
  saveAnalysis,
  saveLatestLocalKey,
  savePdfBytes,
} from "@/lib/cache/idb";
import type { SimulationSpec } from "@/lib/schemas/simulation";

export function UploadCard({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [arxivInput, setArxivInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function processBytes(bytes: ArrayBuffer, titleHint: string, sourceKind: "upload" | "arxiv", arxivId?: string) {
    setError(null);
    setBusy(true);
    try {
      setStage("Reading PDF text layer…");
      const extracted = await extractPdfInBrowser(bytes);

      const localHit = await getAnalysis(extracted.pdfHash);
      if (localHit) {
        await savePdfBytes(extracted.pdfHash, bytes);
        await saveLatestLocalKey(extracted.pdfHash);
        router.push("/lab/local");
        return;
      }

      setStage("Building interactive simulation…");
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfHash: extracted.pdfHash,
          title: titleHint,
          pageCount: extracted.pageCount,
          pages: extracted.pages,
        }),
      });
      const json = (await res.json()) as {
        spec?: SimulationSpec;
        error?: { code?: string; message?: string };
      };

      if (!res.ok || !json.spec) {
        throw new Error(
          json.error?.message ||
            "Could not analyze this PDF. Add GEMINI_API_KEY in .env.local to analyze arbitrary uploads for free.",
        );
      }

      let customSimHtml: string | undefined;
      if (!json.spec.fitsPrimitives) {
        setStage("Generating experimental custom visual…");
        const customRes = await fetch("/api/custom-sim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pdfHash: extracted.pdfHash,
            title: json.spec.meta.title,
            summary: json.spec.meta.summary,
            keyEquations: json.spec.takeaways.map((t) => t.text).slice(0, 4),
            pages: extracted.pages.slice(0, 6),
          }),
        });
        if (customRes.ok) {
          const customJson = (await customRes.json()) as { html?: string };
          customSimHtml = customJson.html;
        }
      }

      await savePdfBytes(extracted.pdfHash, bytes);
      await saveAnalysis({
        pdfHash: extracted.pdfHash,
        title: json.spec.meta.title || titleHint,
        pageCount: extracted.pageCount,
        createdAt: Date.now(),
        spec: json.spec,
        customSimHtml,
        sourceKind,
        arxivId,
      });
      await saveLatestLocalKey(extracted.pdfHash);
      router.push("/lab/local");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process PDF.");
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a .pdf file.");
      return;
    }
    const buf = await file.arrayBuffer();
    await processBytes(buf, file.name.replace(/\.pdf$/i, ""), "upload");
  }

  async function handleArxivSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = arxivInput.trim();
    if (!raw) return;
    setError(null);
    setBusy(true);
    setStage("Fetching paper from arXiv…");
    try {
      const res = await fetch(`/api/fetch-arxiv?id=${encodeURIComponent(raw)}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message || "Could not fetch that arXiv paper.");
      }
      const bytes = await res.arrayBuffer();
      await processBytes(bytes, `arXiv ${raw}`, "arxiv", raw);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch arXiv PDF.");
      setBusy(false);
      setStage("");
    }
  }

  return (
    <div className={compact ? "space-y-2" : "mx-auto max-w-2xl space-y-3"}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFile(e.dataTransfer.files[0]);
        }}
        onClick={() => !busy && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-7 text-center transition ${
          dragging
            ? "border-[#0F766E] bg-[#0F766E]/5"
            : "border-[#D4D4D8] bg-white hover:border-[#0F766E]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        {busy ? (
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#0F766E]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{stage || "Processing…"}</span>
          </div>
        ) : (
          <>
            <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#F0FDFA] text-[#0F766E]">
              <Upload className="h-4 w-4" />
            </div>
            <p className="text-sm font-medium text-[#18181B]">
              Drop a research paper PDF, or <span className="text-[#0F766E]">browse</span>
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              CS/ML, physics, math, or economics · Up to 15 MB · Selectable text
            </p>
          </>
        )}
      </div>

      {/* Inline arXiv fetch */}
      <form onSubmit={handleArxivSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={arxivInput}
          onChange={(e) => setArxivInput(e.target.value)}
          disabled={busy}
          placeholder="Or paste an arXiv ID or link (e.g., 1706.03762)"
          aria-label="arXiv paper ID or URL"
          className="flex-1 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F766E] focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !arxivInput.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#0D5F59] disabled:opacity-40"
        >
          Load
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      {/* Compact single-line privacy note */}
      <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#52525B]">
        <ShieldAlert className="h-3 w-3 shrink-0 text-[#71717A]" />
        Public papers only — free-tier AI providers may review prompts.
      </p>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#B91C1C]"
        >
          {error}
        </div>
      )}
    </div>
  );
}
