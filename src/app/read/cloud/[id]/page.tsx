"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { extractPdfPageRangeText } from "@/lib/pdf/extract-pages";
import type {
  DepthMode,
  EditionOutline,
  InteractiveBlock,
  InteractiveEdition,
} from "@/lib/schemas/edition";
import {
  EditionReader,
  type ReadingProgressSnapshot,
} from "@/components/edition/EditionReader";

interface CloudEditionPayload {
  editionId: string;
  pdfHash: string;
  outline: EditionOutline;
  paper: {
    id: string;
    title: string;
    arxiv_id: string | null;
    storage_path: string | null;
  };
  sections: Array<{ sectionId: string; blocks: InteractiveBlock[] }>;
  progress: {
    active_section_id: string;
    completed_sections: string[];
    scroll_pct: number;
    depth_mode: DepthMode;
  } | null;
  latestJob: {
    id: string;
    section_ids: string[];
    completed_ids: string[];
    failed_ids: string[];
    status: string;
  } | null;
  signedPdfUrl: string | null;
}

const DEFAULT_CONCURRENCY = 3;

export default function CloudEditionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const editionId = params.id;

  const [edition, setEdition] = useState<InteractiveEdition | null>(null);
  const [outline, setOutline] = useState<EditionOutline | null>(null);
  const [pdfHash, setPdfHash] = useState<string>("");
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initialProgress, setInitialProgress] = useState<{
    activeSectionId?: string;
    depth?: DepthMode;
    readSections?: string[];
  }>({});

  const [generatingIds, setGeneratingIds] = useState<string[]>([]);
  const [transformingAll, setTransformingAll] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});

  const stopAllRef = useRef(false);
  const latestEditionRef = useRef<InteractiveEdition | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    latestEditionRef.current = edition;
  }, [edition]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/library/${encodeURIComponent(editionId)}`);
        if (res.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(`/read/cloud/${editionId}`)}`);
          return;
        }
        if (!res.ok) throw new Error("Saved edition could not be opened.");
        const data = (await res.json()) as CloudEditionPayload;
        if (!active) return;

        const blockMap = new Map(data.sections.map((s) => [s.sectionId, s.blocks]));
        const hydrated: InteractiveEdition = {
          schemaVersion: "2.0",
          id: data.editionId,
          arxivId: data.paper.arxiv_id ?? undefined,
          meta: data.outline.meta,
          glossary: data.outline.glossary,
          sections: data.outline.sections.map((s) => ({
            ...s,
            blocks: blockMap.get(s.id) ?? [],
          })),
        };

        setEdition(hydrated);
        latestEditionRef.current = hydrated;
        setOutline(data.outline);
        setPdfHash(data.pdfHash);
        if (data.latestJob && ["queued", "processing", "partial"].includes(data.latestJob.status)) {
          setActiveJobId(data.latestJob.id);
        }
        if (data.progress) {
          setInitialProgress({
            activeSectionId: data.progress.active_section_id || undefined,
            depth: data.progress.depth_mode,
            readSections: data.progress.completed_sections,
          });
        }

        // Load PDF bytes from signed private storage URL or arXiv proxy
        if (data.signedPdfUrl) {
          const pdfRes = await fetch(data.signedPdfUrl);
          if (pdfRes.ok && active) setPdfBytes(await pdfRes.arrayBuffer());
        } else if (data.paper.arxiv_id) {
          const pdfRes = await fetch(`/api/fetch-arxiv?id=${encodeURIComponent(data.paper.arxiv_id)}`);
          if (pdfRes.ok && active) setPdfBytes(await pdfRes.arrayBuffer());
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load edition.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
    };
  }, [editionId, router]);

  const handleProgressChange = useCallback(
    (snapshot: ReadingProgressSnapshot) => {
      if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
      progressTimerRef.current = window.setTimeout(() => {
        void fetch("/api/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            editionId,
            ...snapshot,
          }),
        }).catch(() => {});
      }, 1200);
    },
    [editionId],
  );

  const transformOne = useCallback(
    async (sectionId: string, workerSlot: number, jobId?: string | null) => {
      const target = latestEditionRef.current;
      if (!target || !outline) return false;
      const section = target.sections.find((s) => s.id === sectionId);
      if (!section) return false;

      setGeneratingIds((prev) => (prev.includes(sectionId) ? prev : [...prev, sectionId]));
      setSectionErrors((prev) => {
        const next = { ...prev };
        delete next[sectionId];
        return next;
      });

      try {
        let extractedText = "";
        if (pdfBytes) {
          try {
            extractedText = await extractPdfPageRangeText(pdfBytes, section.pageStart, section.pageEnd, 1);
          } catch {
            extractedText = "";
          }
        }

        const hasUsableText = extractedText.trim().length >= 80;
        let res: Response;
        if (hasUsableText) {
          res = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(target.arxivId ? { arxivId: target.arxivId } : {}),
              pdfHash,
              outline,
              sectionId,
              sectionText: extractedText,
              workerSlot,
            }),
          });
        } else if (target.arxivId) {
          res = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ arxivId: target.arxivId, pdfHash, outline, sectionId, workerSlot }),
          });
        } else if (pdfBytes) {
          const form = new FormData();
          form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "paper.pdf");
          form.append("outline", JSON.stringify(outline));
          form.append("sectionId", sectionId);
          form.append("workerSlot", String(workerSlot));
          res = await fetch("/api/edition/section", { method: "POST", body: form });
        } else {
          throw new Error("Original PDF unavailable.");
        }

        const data = (await res.json()) as { blocks?: InteractiveBlock[]; error?: string };
        if (!res.ok || !data.blocks) {
          throw new Error(data.error || "Could not transform chapter.");
        }

        setEdition((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === sectionId ? { ...s, blocks: data.blocks! } : s,
            ),
          };
          latestEditionRef.current = next;
          return next;
        });

        // Persist chapter + update resumable job queue in Postgres
        if (jobId) {
          await fetch(`/api/jobs/${jobId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sectionId, outcome: "completed", blocks: data.blocks }),
          }).catch(() => {});
        } else {
          await fetch("/api/library", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(target.arxivId ? { arxivId: target.arxivId } : {}),
              pdfHash,
              outline,
              sections: (latestEditionRef.current?.sections ?? [])
                .filter((s) => s.blocks.length > 0)
                .map((s) => ({ sectionId: s.id, blocks: s.blocks })),
            }),
          }).catch(() => {});
        }
        return true;
      } catch (err) {
        if (jobId) {
          await fetch(`/api/jobs/${jobId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sectionId, outcome: "failed" }),
          }).catch(() => {});
        }
        setSectionErrors((prev) => ({
          ...prev,
          [sectionId]: err instanceof Error ? err.message : "Chapter transformation failed.",
        }));
        return false;
      } finally {
        setGeneratingIds((prev) => prev.filter((id) => id !== sectionId));
      }
    },
    [outline, pdfBytes, pdfHash],
  );

  const handleTransformAll = useCallback(async () => {
    const target = latestEditionRef.current;
    if (!target || transformingAll) return;
    const queue = target.sections.filter((s) => s.blocks.length === 0).map((s) => s.id);
    if (queue.length === 0) return;

    stopAllRef.current = false;
    setTransformingAll(true);

    // Create/reuse persistent Postgres transform job so progress survives reloads
    let jobId = activeJobId;
    if (!jobId) {
      try {
        const res = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ editionId, sectionIds: queue }),
        });
        if (res.ok) {
          const j = (await res.json()) as { job?: { id: string } };
          jobId = j.job?.id ?? null;
          setActiveJobId(jobId);
        }
      } catch {
        jobId = null;
      }
    }

    let cursor = 0;
    const workers = Math.min(DEFAULT_CONCURRENCY, queue.length);
    const runWorker = async (slot: number) => {
      while (!stopAllRef.current) {
        const idx = cursor++;
        if (idx >= queue.length) break;
        await transformOne(queue[idx], slot, jobId);
      }
    };

    try {
      await Promise.all(Array.from({ length: workers }, (_, i) => runWorker(i)));
    } finally {
      setTransformingAll(false);
    }
  }, [activeJobId, editionId, transformOne, transformingAll]);

  const handleStopAll = useCallback(() => {
    stopAllRef.current = true;
    setTransformingAll(false);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-[#FAF9F6] text-xs text-[#52525B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
        Opening saved edition…
      </div>
    );
  }

  if (error || !edition) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <p className="font-editorial text-xl text-[#18181B]">
          {error ?? "Saved edition unavailable"}
        </p>
        <Link href="/library" className="text-xs font-medium text-[#0F766E] hover:underline">
          Back to My Library
        </Link>
      </main>
    );
  }

  return (
    <EditionReader
      edition={edition}
      cloudEditionId={editionId}
      pdfBytes={pdfBytes}
      initialActiveSectionId={initialProgress.activeSectionId}
      initialDepth={initialProgress.depth}
      initialReadSections={initialProgress.readSections}
      onProgressChange={handleProgressChange}
      onGenerateSection={async (id) => {
        await transformOne(id, 0, activeJobId);
      }}
      onTransformAll={() => void handleTransformAll()}
      transformingAll={transformingAll}
      onStopTransformAll={handleStopAll}
      generatingSectionIds={generatingIds}
      sectionErrors={sectionErrors}
    />
  );
}
