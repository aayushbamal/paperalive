"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, StickyNote, Trash2, Loader2, Plus } from "lucide-react";

export interface MarginNoteItem {
  id: string;
  section_id: string;
  block_id: string | null;
  page: number | null;
  note_text: string;
  created_at: string;
}

interface MarginNotesPanelProps {
  open: boolean;
  editionId: string;
  activeSectionId: string;
  activeSectionTitle: string;
  activePage: number;
  onClose: () => void;
  onJumpPage?: (page: number) => void;
}

export function MarginNotesPanel({
  open,
  editionId,
  activeSectionId,
  activeSectionTitle,
  activePage,
  onClose,
  onJumpPage,
}: MarginNotesPanelProps) {
  const [notes, setNotes] = useState<MarginNoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const r = await fetch(`/api/notes?editionId=${encodeURIComponent(editionId)}`);
        if (!r.ok) throw new Error("Could not load notes");
        const data = (await r.json()) as { notes?: MarginNoteItem[] };
        if (active) setNotes(data.notes ?? []);
      } catch {
        if (active) setError("Could not load saved notes right now.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, editionId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editionId,
          sectionId: activeSectionId,
          page: activePage,
          noteText: text,
        }),
      });
      const data = (await res.json()) as { note?: MarginNoteItem; error?: string };
      if (!res.ok || !data.note) throw new Error(data.error || "Could not save note");
      setNotes((prev) => [data.note!, ...prev]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    await fetch(`/api/notes?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="notes-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="no-print fixed inset-0 z-40 bg-[#18181B]/20 backdrop-blur-[1px]"
          />
          <motion.aside
            key="notes-sheet"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Margin notes"
            className="no-print fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E7E3DA] bg-[#FAF9F6] shadow-2xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E3DA] bg-white px-5">
              <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-[#0F766E]" />
                <span className="font-editorial text-base font-medium text-[#18181B]">
                  Saved Margin Notes
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close margin notes"
                className="rounded-full p-1.5 text-[#52525B] hover:bg-[#F4F1EA] hover:text-[#18181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdd} className="border-b border-[#E7E3DA] bg-white p-4">
              <p className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                Tagging · {activeSectionTitle} (p.{activePage})
              </p>
              <textarea
                rows={3}
                maxLength={2000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a note, insight, or question tied to this section…"
                className="w-full resize-none rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="font-mono-num text-[10px] text-[#71717A]">
                  {draft.length}/2000
                </span>
                <button
                  type="submit"
                  disabled={saving || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-3.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#0D5F59] disabled:opacity-45"
                >
                  {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                  Save note
                </button>
              </div>
              {error && <p className="mt-2 text-[11px] text-[#DC2626]">{error}</p>}
            </form>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#52525B]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                  Loading notes…
                </div>
              ) : notes.length === 0 ? (
                <p className="py-12 text-center text-xs leading-relaxed text-[#71717A]">
                  No margin notes saved yet. Capture insights here and they sync across every device.
                </p>
              ) : (
                notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#E7E3DA] bg-white p-3.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => n.page && onJumpPage?.(n.page)}
                        className="font-mono-num text-[10px] font-medium text-[#B45309] hover:underline"
                      >
                        {n.page ? `p.${n.page}` : n.section_id}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(n.id)}
                        aria-label="Delete note"
                        className="rounded p-1 text-[#71717A] transition hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#18181B]">
                      {n.note_text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
