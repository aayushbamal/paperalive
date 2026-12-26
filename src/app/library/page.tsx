"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Lock,
  Settings,
  Share2,
  Trash2,
} from "lucide-react";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";

interface LibraryItem {
  editionId: string;
  paperId: string;
  pdfHash: string;
  status: string;
  totalSections: number;
  completedSectionsCount: number;
  updatedAt: string;
  paper: {
    id: string;
    title: string;
    subtitle: string | null;
    authors: string;
    venue_or_year: string;
    domain_label: string;
    page_count: number;
    arxiv_id: string | null;
    storage_path: string | null;
    visibility: "private" | "unlisted" | "public";
    share_slug: string | null;
  } | null;
  progress: {
    active_section_id: string;
    completed_sections: string[];
    scroll_pct: number;
    depth_mode: string;
    last_opened_at: string;
  } | null;
  activeJob: {
    id: string;
    status: string;
    section_ids: string[];
    completed_ids: string[];
    failed_ids: string[];
  } | null;
}

export default function LibraryPage() {
  const router = useRouter();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/library");
      if (res.status === 401) {
        router.replace("/login?next=/library");
        return;
      }
      const data = (await res.json()) as { items?: LibraryItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not load library");
      setItems(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load library");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadLibrary(), 0);
    return () => window.clearTimeout(t);
  }, [loadLibrary]);

  async function handleToggleShare(item: LibraryItem) {
    if (!item.paper?.arxiv_id) return;
    setBusyId(item.editionId);
    setError(null);
    try {
      const nextVis = item.paper.visibility === "private" ? "public" : "private";
      const res = await fetch(`/api/library/${item.editionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVis }),
      });
      const data = (await res.json()) as {
        visibility?: "private" | "public" | "unlisted";
        shareSlug?: string;
        error?: string;
      };
      if (!res.ok || !data.visibility) {
        throw new Error(data.error || "Could not update sharing");
      }
      setItems((prev) =>
        prev.map((it) =>
          it.editionId === item.editionId && it.paper
            ? {
                ...it,
                paper: {
                  ...it.paper,
                  visibility: data.visibility!,
                  share_slug: data.shareSlug ?? it.paper.share_slug,
                },
              }
            : it,
        ),
      );
      if (data.visibility !== "private" && data.shareSlug) {
        const shareUrl = `${window.location.origin}/share/${data.shareSlug}`;
        await navigator.clipboard?.writeText(shareUrl).catch(() => {});
        setCopiedId(item.editionId);
        window.setTimeout(() => setCopiedId(null), 2200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sharing update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(editionId: string) {
    setBusyId(editionId);
    try {
      const res = await fetch(`/api/library/${editionId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete edition");
      setItems((prev) => prev.filter((it) => it.editionId !== editionId));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 pb-24 pt-7 sm:px-10">
      <header className="flex items-center justify-between border-b border-[#E7E3DA] pb-5">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <PaperAliveLogo size={22} />
            PaperAlive
          </Link>
          <span className="h-3.5 w-px bg-[#DFDACE]" />
          <span className="font-editorial text-lg font-medium text-[#18181B]">
            My Library
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
          >
            <Settings className="h-3.5 w-3.5" />
            Account
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F766E]"
          >
            Transform paper
          </Link>
        </div>
      </header>

      <section className="mt-10">
        <h1 className="font-editorial text-4xl font-medium tracking-[-0.02em] text-[#18181B]">
          Saved editions
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Resume right where you left off across devices, manage shared arXiv links, or delete private PDFs anytime.
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-xs text-[#52525B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
          Loading your library…
        </div>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-[#D6D1C4] bg-[#F4F1EA]/60 px-6 py-16 text-center">
          <BookOpen className="mx-auto h-6 w-6 text-[#0F766E]" />
          <p className="font-editorial mt-3 text-xl text-[#18181B]">
            Your library is empty
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#52525B]">
            Upload any PDF or paste an arXiv ID on the home page while signed in — it will automatically sync here with your progress and notes.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#0D5F59]"
          >
            Transform your first paper
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {items.map((item) => {
            if (!item.paper) return null;
            const buildPct = Math.round(
              (item.completedSectionsCount / Math.max(1, item.totalSections)) * 100,
            );
            const readPct = item.progress?.scroll_pct ?? 0;
            const canShare = Boolean(item.paper.arxiv_id);
            const isShared = item.paper.visibility !== "private" && Boolean(item.paper.share_slug);

            return (
              <div
                key={item.editionId}
                className="pa-paper-shadow rounded-2xl border border-[#E7E3DA] bg-white p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                      <span className="text-[#0F766E]">
                        {item.paper.domain_label || "Research Edition"}
                      </span>
                      {item.paper.venue_or_year && (
                        <>
                          <span>·</span>
                          <span>{item.paper.venue_or_year}</span>
                        </>
                      )}
                      {item.paper.arxiv_id ? (
                        <>
                          <span>·</span>
                          <span className="font-mono-num lowercase tracking-normal">
                            arXiv:{item.paper.arxiv_id}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 normal-case tracking-normal text-[#52525B]">
                            <Lock className="h-3 w-3" /> Private PDF
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="font-editorial mt-2 text-2xl font-medium text-[#18181B]">
                      {item.paper.title}
                    </h2>
                    {item.paper.subtitle && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                        {item.paper.subtitle}
                      </p>
                    )}

                    {/* Progress bars */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-[#52525B]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num">
                          {item.completedSectionsCount}/{item.totalSections} chapters
                        </span>
                        <div className="h-1 w-24 overflow-hidden rounded-full bg-[#E7E3DA]">
                          <div
                            className="h-full bg-[#0F766E]"
                            style={{ width: `${buildPct}%` }}
                          />
                        </div>
                      </div>
                      <span className="font-mono-num text-[#71717A]">
                        {readPct}% read
                        {item.progress?.depth_mode ? ` · ${item.progress.depth_mode}` : ""}
                      </span>
                      {item.activeJob && (
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-medium text-[#92400E]">
                          Job resumable ({item.activeJob.completed_ids.length}/
                          {item.activeJob.section_ids.length})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canShare && (
                      <button
                        type="button"
                        disabled={busyId === item.editionId}
                        onClick={() => void handleToggleShare(item)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                          isShared
                            ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                            : "border-[#E7E3DA] bg-white text-[#52525B] hover:border-[#0F766E] hover:text-[#0F766E]"
                        }`}
                      >
                        {copiedId === item.editionId ? (
                          <>
                            <Check className="h-3 w-3" /> Link copied
                          </>
                        ) : (
                          <>
                            <Share2 className="h-3 w-3" />
                            {isShared ? "Public (unshare)" : "Share link"}
                          </>
                        )}
                      </button>
                    )}

                    {confirmDeleteId === item.editionId ? (
                      <button
                        type="button"
                        disabled={busyId === item.editionId}
                        onClick={() => void handleDelete(item.editionId)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-3 py-1.5 text-[11px] font-medium text-white"
                      >
                        Confirm delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${item.paper.title}`}
                        onClick={() => setConfirmDeleteId(item.editionId)}
                        className="rounded-full border border-[#E7E3DA] p-1.5 text-[#71717A] transition hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <Link
                      href={`/read/cloud/${item.editionId}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F766E]"
                    >
                      {readPct > 0 ? "Resume" : "Open"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
