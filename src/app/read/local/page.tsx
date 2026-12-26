"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Loader2 } from "lucide-react";
import {
  getEdition,
  getLatestEditionKey,
  getPdfBytes,
  saveEdition,
} from "@/lib/cache/idb";
import { extractPdfPageRangeText } from "@/lib/pdf/extract-pages";
import type {
  EditionOutline,
  InteractiveBlock,
  InteractiveEdition,
} from "@/lib/schemas/edition";
import { EditionReader } from "@/components/edition/EditionReader";

interface StoredFullEdition extends InteractiveEdition {
  outline: EditionOutline;
  pdfHash: string;
}

const DEFAULT_PARALLEL_WORKERS = 3;

export default function ReadLocalEditionPage() {
  const router = useRouter();
  const [edition, setEdition] = useState<StoredFullEdition | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingCloud, setSavingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [generatingIds, setGeneratingIds] = useState<string[]>([]);
  const [transformingAll, setTransformingAll] = useState(false);
  const [concurrency, setConcurrency] = useState(DEFAULT_PARALLEL_WORKERS);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});

  const stopAllRef = useRef(false);
  const latestEditionRef = useRef<StoredFullEdition | null>(null);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    latestEditionRef.current = edition;
  }, [edition]);

  // Pick up configured worker pool size safely from /api/health
  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { editionPool?: { concurrency?: number } } | null) => {
        const c = d?.editionPool?.concurrency;
        if (typeof c === "number" && Number.isInteger(c) && c >= 1 && c <= 6) {
          setConcurrency(c);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      const key = await getLatestEditionKey();
      if (!key) {
        setLoading(false);
        return;
      }
      const [stored, bytes] = await Promise.all([
        getEdition<StoredFullEdition>(key),
        getPdfBytes(key),
      ]);
      latestEditionRef.current = stored;
      setEdition(stored);
      setPdfBytes(bytes);
      setLoading(false);
    })();
  }, []);

  const persistEditionUpdate = useCallback(
    (sectionId: string, blocks: InteractiveBlock[]) => {
      const base = latestEditionRef.current;
      if (!base) return;
      const updated: StoredFullEdition = {
        ...base,
        sections: base.sections.map((s) =>
          s.id === sectionId ? { ...s, blocks } : s,
        ),
      };
      latestEditionRef.current = updated;
      setEdition(updated);

      // Serialize IndexedDB writes so parallel workers never clobber each other
      persistQueueRef.current = persistQueueRef.current
        .then(() => saveEdition(updated.pdfHash, updated))
        .catch(() => {});
    },
    [],
  );

  const handleGenerateSection = useCallback(
    async (sectionId: string, workerSlot = 0): Promise<boolean> => {
      const target = latestEditionRef.current;
      if (!target) return false;
      const section = target.sections.find((s) => s.id === sectionId);
      if (!section) return false;

      setGeneratingIds((prev) =>
        prev.includes(sectionId) ? prev : [...prev, sectionId],
      );
      setSectionErrors((prev) => {
        const next = { ...prev };
        delete next[sectionId];
        return next;
      });

      try {
        let extractedText = "";
        if (pdfBytes) {
          try {
            extractedText = await extractPdfPageRangeText(
              pdfBytes,
              section.pageStart,
              section.pageEnd,
              1,
            );
          } catch {
            extractedText = "";
          }
        }

        const hasUsableText = extractedText.trim().length >= 80;
        let res: Response;

        if (hasUsableText) {
          // Fast multi-provider JSON path: avoids re-uploading multi-MB PDFs per chapter
          res = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(target.arxivId ? { arxivId: target.arxivId } : {}),
              pdfHash: target.pdfHash,
              outline: target.outline,
              sectionId,
              sectionText: extractedText,
              workerSlot,
            }),
          });
        } else if (target.arxivId) {
          res = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              arxivId: target.arxivId,
              pdfHash: target.pdfHash,
              outline: target.outline,
              sectionId,
              workerSlot,
            }),
          });
        } else if (pdfBytes) {
          // Scanned PDF fallback: send native PDF bytes directly to Gemini
          const form = new FormData();
          form.append(
            "file",
            new Blob([pdfBytes], { type: "application/pdf" }),
            "paper.pdf",
          );
          form.append("outline", JSON.stringify(target.outline));
          form.append("sectionId", sectionId);
          form.append("workerSlot", String(workerSlot));
          res = await fetch("/api/edition/section", { method: "POST", body: form });
        } else {
          throw new Error("Original PDF bytes missing — please re-upload this paper.");
        }

        const data = (await res.json()) as {
          blocks?: InteractiveBlock[];
          error?: string;
          details?: string;
        };
        if (!res.ok || !data.blocks) {
          const msg = data.details
            ? `${data.error || "Could not transform this chapter."} (${data.details.slice(0, 160)})`
            : data.error || "Could not transform this chapter.";
          throw new Error(msg);
        }

        persistEditionUpdate(sectionId, data.blocks);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Chapter transformation failed.";
        setSectionErrors((prev) => ({ ...prev, [sectionId]: msg }));
        return false;
      } finally {
        setGeneratingIds((prev) => prev.filter((id) => id !== sectionId));
      }
    },
    [pdfBytes, persistEditionUpdate],
  );

  const handleTransformAll = useCallback(async () => {
    const startEdition = latestEditionRef.current;
    if (!startEdition || transformingAll) return;

    const queue = startEdition.sections
      .filter((s) => s.blocks.length === 0)
      .map((s) => s.id);
    if (queue.length === 0) return;

    stopAllRef.current = false;
    setTransformingAll(true);

    let cursor = 0;
    const workerCount = Math.min(concurrency, queue.length);

    const runWorker = async (workerSlot: number) => {
      while (!stopAllRef.current) {
        const idx = cursor++;
        if (idx >= queue.length) break;
        const secId = queue[idx];
        const latestSec = latestEditionRef.current?.sections.find(
          (s) => s.id === secId,
        );
        if (latestSec && latestSec.blocks.length > 0) continue;
        await handleGenerateSection(secId, workerSlot);
      }
    };

    try {
      await Promise.all(
        Array.from({ length: workerCount }, (_, slot) => runWorker(slot)),
      );
      await persistQueueRef.current;
    } finally {
      setTransformingAll(false);
    }
  }, [concurrency, transformingAll, handleGenerateSection]);

  const handleStopTransformAll = useCallback(() => {
    stopAllRef.current = true;
    setTransformingAll(false);
  }, []);

  const handleSaveToCloud = useCallback(async () => {
    const target = latestEditionRef.current;
    if (!target || savingCloud) return;
    setSavingCloud(true);
    setCloudError(null);
    try {
      let storagePath: string | undefined;
      if (!target.arxivId && pdfBytes) {
        const form = new FormData();
        form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "paper.pdf");
        const upRes = await fetch("/api/storage/upload", { method: "POST", body: form });
        if (upRes.status === 401) {
          router.push("/login?next=/read/local");
          return;
        }
        if (upRes.ok) {
          const upData = (await upRes.json()) as { storagePath?: string };
          storagePath = upData.storagePath;
        }
      }

      const res = await fetch("/api/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(target.arxivId ? { arxivId: target.arxivId } : {}),
          pdfHash: target.pdfHash,
          outline: target.outline,
          ...(storagePath ? { storagePath } : {}),
          sections: target.sections
            .filter((s) => s.blocks.length > 0)
            .map((s) => ({ sectionId: s.id, blocks: s.blocks })),
        }),
      });
      if (res.status === 401) {
        router.push("/login?next=/read/local");
        return;
      }
      const data = (await res.json()) as { editionId?: string; error?: string };
      if (!res.ok || !data.editionId) {
        throw new Error(data.error || "Could not save edition");
      }
      router.push(`/read/cloud/${data.editionId}`);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : "Could not save to library.");
    } finally {
      setSavingCloud(false);
    }
  }, [pdfBytes, router, savingCloud]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-xs text-[#52525B]">
        Opening interactive edition…
      </div>
    );
  }

  if (!edition) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <p className="font-editorial text-xl text-[#18181B]">No uploaded edition yet.</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Drop any PDF or explore the full Attention edition
        </Link>
      </div>
    );
  }

  return (
    <EditionReader
      edition={edition}
      pdfBytes={pdfBytes}
      extraHeaderActions={
        <button
          type="button"
          disabled={savingCloud}
          onClick={() => void handleSaveToCloud()}
          title={cloudError ?? "Save this edition to your cloud library"}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-3 py-1.5 text-[11px] font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-50"
        >
          {savingCloud ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5 text-[#0F766E]" />
          )}
          <span className="hidden sm:inline">
            {savingCloud ? "Saving…" : cloudError ? "Retry save" : "Save"}
          </span>
        </button>
      }
      onGenerateSection={async (id) => {
        await handleGenerateSection(id, 0);
      }}
      onTransformAll={() => {
        void handleTransformAll();
      }}
      transformingAll={transformingAll}
      onStopTransformAll={handleStopTransformAll}
      generatingSectionIds={generatingIds}
      sectionErrors={sectionErrors}
    />
  );
}
