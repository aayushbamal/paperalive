"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, ArrowRight, Loader2 } from "lucide-react";
import { hasPdfMagicHeader } from "@/lib/pdf/extract";
import { getEdition, saveEdition, savePdfBytes } from "@/lib/cache/idb";
import type { EditionOutline, InteractiveBlock } from "@/lib/schemas/edition";

export function UploadCard({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [arxivInput, setArxivInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function transformFullPaper(opts: {
    bytes?: ArrayBuffer;
    arxivId?: string;
    titleHint?: string;
  }) {
    setError(null);
    setBusy(true);
    try {
      setStage("Reading full paper structure & equations…");

      let outlineRes: Response;
      let rawBytes = opts.bytes;

      if (opts.arxivId) {
        outlineRes = await fetch("/api/edition/outline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ arxivId: opts.arxivId, title: opts.titleHint }),
        });
      } else if (rawBytes) {
        if (!hasPdfMagicHeader(rawBytes)) {
          throw new Error("That file doesn't look like a valid PDF document.");
        }
        if (rawBytes.byteLength > 15 * 1024 * 1024) {
          throw new Error("PDF exceeds the 15 MB limit.");
        }
        const form = new FormData();
        form.append(
          "file",
          new Blob([rawBytes], { type: "application/pdf" }),
          `${opts.titleHint || "paper"}.pdf`,
        );
        outlineRes = await fetch("/api/edition/outline", {
          method: "POST",
          body: form,
        });
      } else {
        throw new Error("No PDF provided.");
      }

      const outlineData = (await outlineRes.json()) as {
        outline?: EditionOutline;
        pdfHash?: string;
        error?: string;
        code?: string;
      };

      if (!outlineRes.ok || !outlineData.outline || !outlineData.pdfHash) {
        if (outlineData.code === "GEMINI_KEY_REQUIRED") {
          throw new Error(
            "Paper transformation isn't configured on this server yet. Meanwhile, open the complete Attention edition below!",
          );
        }
        throw new Error(outlineData.error || "Could not map this paper right now.");
      }

      const { outline, pdfHash } = outlineData;

      // Also cache arXiv PDF bytes locally for the slide-over PDF peek drawer
      if (opts.arxivId && !rawBytes) {
        const pdfRes = await fetch(
          `/api/fetch-arxiv?id=${encodeURIComponent(opts.arxivId)}`,
        );
        if (pdfRes.ok) rawBytes = await pdfRes.arrayBuffer();
      }
      if (rawBytes) await savePdfBytes(pdfHash, rawBytes);

      const existing = await getEdition<{
        outline?: { sections?: Array<{ id: string }> };
        sections: Array<{ id: string; blocks: InteractiveBlock[] }>;
      }>(pdfHash);
      const outlineMatches =
        existing &&
        existing.sections.length === outline.sections.length &&
        existing.sections.every((s, idx) => s.id === outline.sections[idx]?.id);
      if (outlineMatches && existing.sections.some((s) => s.blocks.length > 0)) {
        await saveEdition(pdfHash, existing);
        router.push("/read/local");
        return;
      }

      // Immediately transform the first chapter so the paper opens alive on arrival
      const firstSection = outline.sections[0];
      let firstBlocks: InteractiveBlock[] = [];
      if (firstSection) {
        setStage(`Crafting chapter 01: ${firstSection.title}…`);
        let secRes: Response;
        if (opts.arxivId) {
          secRes = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              arxivId: opts.arxivId,
              pdfHash,
              outline,
              sectionId: firstSection.id,
            }),
          });
        } else {
          const form = new FormData();
          form.append("file", new Blob([rawBytes!], { type: "application/pdf" }), "paper.pdf");
          form.append("outline", JSON.stringify(outline));
          form.append("sectionId", firstSection.id);
          secRes = await fetch("/api/edition/section", { method: "POST", body: form });
        }
        if (secRes.ok) {
          const secJson = (await secRes.json()) as { blocks?: InteractiveBlock[] };
          firstBlocks = secJson.blocks ?? [];
        }
      }

      await saveEdition(pdfHash, {
        schemaVersion: "2.0",
        id: pdfHash,
        pdfHash,
        arxivId: opts.arxivId,
        outline,
        meta: outline.meta,
        glossary: outline.glossary,
        sections: outline.sections.map((s, idx) => ({
          ...s,
          blocks: idx === 0 ? firstBlocks : [],
        })),
      });

      router.push("/read/local");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to transform paper.");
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
    await transformFullPaper({ bytes: buf, titleHint: file.name.replace(/\.pdf$/i, "") });
  }

  async function handleArxivSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = arxivInput.trim();
    if (!raw) return;
    await transformFullPaper({ arxivId: raw });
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
        className={`pa-paper-shadow flex cursor-pointer items-center justify-between gap-4 rounded-2xl border bg-white px-6 py-5 text-left transition ${
          dragging
            ? "border-[#0F766E] bg-[#F0FDFA]/50"
            : "border-[#E7E3DA] hover:border-[#0F766E]/60"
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
          <div className="flex w-full items-center justify-center gap-2.5 py-2 text-sm font-medium text-[#0F766E]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{stage || "Transforming full paper…"}</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F4F1EA] text-[#0F766E]">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-[#18181B]">
                  Drop any research paper PDF
                </p>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  CS, Physics, Math, Engineering, Economics · Full multi-chapter transformation
                </p>
              </div>
            </div>
            <span className="hidden shrink-0 rounded-full border border-[#E7E3DA] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#18181B] sm:inline-block">
              Browse
            </span>
          </>
        )}
      </div>

      {/* Seamless arXiv hairline input */}
      <form onSubmit={handleArxivSubmit} className="flex items-center gap-2 pt-1">
        <input
          type="text"
          value={arxivInput}
          onChange={(e) => setArxivInput(e.target.value)}
          disabled={busy}
          placeholder="Or paste any arXiv ID or URL (e.g., 1706.03762, 2301.08222, 2104.12029)"
          aria-label="arXiv paper ID or URL"
          className="flex-1 rounded-full border border-[#E7E3DA] bg-white/90 px-4 py-2.5 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F766E] focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !arxivInput.trim()}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#0F766E] disabled:opacity-35"
        >
          Transform
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </form>

      <p className="text-center text-[11px] text-[#71717A]">
        Reads equations, figures &amp; tables across every page — please use public papers only.
      </p>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs leading-relaxed text-[#991B1B]"
        >
          {error}
        </div>
      )}
    </div>
  );
}
