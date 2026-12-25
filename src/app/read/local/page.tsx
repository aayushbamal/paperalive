"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  getEdition,
  getLatestEditionKey,
  getPdfBytes,
  saveEdition,
} from "@/lib/cache/idb";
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

export default function ReadLocalEditionPage() {
  const [edition, setEdition] = useState<StoredFullEdition | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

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
      setEdition(stored);
      setPdfBytes(bytes);
      setLoading(false);
    })();
  }, []);

  const handleGenerateSection = useCallback(
    async (sectionId: string) => {
      if (!edition) return;
      setGeneratingId(sectionId);
      setSectionError(null);
      try {
        let res: Response;
        if (edition.arxivId) {
          res = await fetch("/api/edition/section", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              arxivId: edition.arxivId,
              pdfHash: edition.pdfHash,
              outline: edition.outline,
              sectionId,
            }),
          });
        } else if (pdfBytes) {
          const form = new FormData();
          form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "paper.pdf");
          form.append("outline", JSON.stringify(edition.outline));
          form.append("sectionId", sectionId);
          res = await fetch("/api/edition/section", { method: "POST", body: form });
        } else {
          throw new Error("Original PDF bytes missing — please re-upload this paper.");
        }

        const data = (await res.json()) as {
          blocks?: InteractiveBlock[];
          error?: string;
        };
        if (!res.ok || !data.blocks) {
          throw new Error(data.error || "Could not transform this chapter.");
        }

        const updated: StoredFullEdition = {
          ...edition,
          sections: edition.sections.map((s) =>
            s.id === sectionId ? { ...s, blocks: data.blocks! } : s,
          ),
        };
        setEdition(updated);
        await saveEdition(edition.pdfHash, updated);
      } catch (err) {
        setSectionError(
          err instanceof Error ? err.message : "Chapter synthesis failed.",
        );
      } finally {
        setGeneratingId(null);
      }
    },
    [edition, pdfBytes],
  );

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
      onGenerateSection={handleGenerateSection}
      generatingSectionId={generatingId}
      sectionError={sectionError}
    />
  );
}
