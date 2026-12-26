"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Library, LogIn } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export function AuthStatusLink({ compact = false }: { compact?: boolean }) {
  const [email, setEmail] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      const t = window.setTimeout(() => setChecked(true), 0);
      return () => window.clearTimeout(t);
    }

    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setEmail(data.user?.email ?? null);
        setChecked(true);
      })
      .catch(() => {
        if (active) setChecked(true);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setEmail(session?.user?.email ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!checked) return null;

  if (email) {
    return (
      <Link
        href="/library"
        className={`inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E] ${
          compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-1.5 text-xs"
        }`}
      >
        <Library className="h-3.5 w-3.5 text-[#0F766E]" />
        <span className={compact ? "hidden sm:inline" : ""}>My Library</span>
      </Link>
    );
  }

  return (
    <Link
      href="/login"
      className={`inline-flex items-center gap-1.5 rounded-full border border-[#E7E3DA] bg-white font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B] ${
        compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-1.5 text-xs"
      }`}
    >
      <LogIn className="h-3.5 w-3.5" />
      <span className={compact ? "hidden sm:inline" : ""}>Sign in</span>
    </Link>
  );
}
