"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, LogOut, Save } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [plan, setPlan] = useState("free");
  const [paperCount, setPaperCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => {
        if (r.status === 401) {
          router.replace("/login?next=/settings");
          return null;
        }
        return r.json();
      })
      .then(
        (
          d: {
            email?: string;
            displayName?: string;
            plan?: string;
            paperCount?: number;
          } | null,
        ) => {
          if (!d) return;
          setEmail(d.email ?? "");
          setDisplayName(d.displayName ?? "");
          setPlan(d.plan ?? "free");
          setPaperCount(d.paperCount ?? 0);
        },
      )
      .finally(() => setLoading(false));
  }, [router]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      if (!res.ok) throw new Error("Could not update profile");
      setStatusMsg("Profile saved.");
    } catch {
      setStatusMsg("Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase?.auth.signOut({ scope: "local" });
    router.push("/");
    router.refresh();
  }

  return (
    <main className="mx-auto max-w-xl px-6 pb-24 pt-7 sm:px-10">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Library
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[#18181B] transition hover:text-[#0F766E]"
        >
          <PaperAliveLogo size={22} />
          <span className="font-editorial text-sm font-medium">PaperAlive</span>
        </Link>
      </div>

      <div className="pa-paper-shadow mt-8 rounded-2xl border border-[#E7E3DA] bg-white p-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#0F766E]">
          Account Settings
        </p>
        <h1 className="font-editorial mt-2 text-3xl font-medium text-[#18181B]">
          Profile &amp; session
        </h1>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-xs text-[#52525B]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
            Loading account…
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-4 text-xs">
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">
                  Plan
                </p>
                <p className="mt-1 font-medium capitalize text-[#18181B]">{plan}</p>
              </div>
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">
                  Saved Papers
                </p>
                <p className="font-mono-num mt-1 font-medium text-[#18181B]">
                  {paperCount}
                </p>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#52525B]">Email</span>
                <input
                  type="email"
                  disabled
                  value={email}
                  className="w-full rounded-xl border border-[#E7E3DA] bg-[#F4F1EA] px-3.5 py-2.5 text-xs text-[#52525B]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#52525B]">Display name</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#0D5F59] disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save changes
                </button>
                {statusMsg && <span className="text-xs text-[#0F766E]">{statusMsg}</span>}
              </div>
            </form>

            <div className="border-t border-[#E7E3DA] pt-5">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white px-4 py-2 text-xs font-medium text-[#52525B] transition hover:border-[#DC2626] hover:text-[#DC2626]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out of this device
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
