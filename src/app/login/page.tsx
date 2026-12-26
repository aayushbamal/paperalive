"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Mail, Lock, Sparkles } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/supabase/config";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNextPath(params.get("next"), "/library");
  const initialError = params.get("error");

  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    initialError === "exchange_failed"
      ? "That sign-in link expired or was already used. Please try again."
      : initialError === "missing_code"
        ? "That sign-in link was missing its verification code. Please request a new link."
        : initialError === "auth_unavailable"
          ? "Account services are not configured on this server."
          : null,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      setError("Account services are not configured on this server.");
      return;
    }

    setBusy(true);
    try {
      const origin = window.location.origin;
      if (mode === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (otpErr) throw otpErr;
        setMessage("Check your inbox for a one-click sign-in link.");
        return;
      }

      if (mode === "signup") {
        const { data, error: upErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (upErr) throw upErr;
        if (data.session) {
          router.push(nextPath);
          router.refresh();
        } else {
          setMessage("Account created! Check your email to confirm and continue.");
        }
        return;
      }

      const { error: inErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (inErr) throw inErr;
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link
        href="/"
        className="mb-8 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to PaperAlive
      </Link>

      <div className="pa-paper-shadow rounded-2xl border border-[#E7E3DA] bg-white p-8">
        <div className="flex items-center gap-2.5">
          <PaperAliveLogo size={32} />
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#0F766E]">
            PaperAlive Account
          </p>
        </div>
        <h1 className="font-editorial mt-2 text-3xl font-medium text-[#18181B]">
          Save your library &amp; reading progress
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
          Sync transformed papers, reading depth, margin notes, and background jobs across every device. Public editions remain readable without signing in.
        </p>

        {/* Mode switch */}
        <div className="mt-6 grid grid-cols-3 rounded-full border border-[#E7E3DA] bg-[#FAF9F6] p-0.5 text-[11px] font-medium">
          {(
            [
              ["signin", "Sign in"],
              ["signup", "Create"],
              ["magic", "Email link"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError(null);
                setMessage(null);
              }}
              className={`rounded-full py-1.5 transition ${
                mode === id ? "bg-[#18181B] text-white" : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[11px] font-medium text-[#52525B]">Email address</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] py-2.5 pl-9 pr-3 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>
          </label>

          {mode !== "magic" && (
            <label className="block space-y-1.5">
              <span className="text-[11px] font-medium text-[#52525B]">Password</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] py-2.5 pl-9 pr-3 text-xs text-[#18181B] placeholder:text-[#71717A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0F766E] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#0D5F59] disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Working…
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {mode === "signin"
                  ? "Sign in"
                  : mode === "signup"
                    ? "Create account"
                    : "Send magic link"}
              </>
            )}
          </button>
        </form>

        {message && (
          <p className="mt-4 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2.5 text-xs text-[#115E59]">
            {message}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
          >
            {error}
          </p>
        )}

        <p className="mt-6 text-center text-[11px] text-[#71717A]">
          Just exploring?{" "}
          <Link href="/read/attention" className="font-medium text-[#0F766E] hover:underline">
            Open the full Attention edition
          </Link>{" "}
          with no account required.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-xs text-[#52525B]">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
