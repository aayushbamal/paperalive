import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

function noStoreRedirect(url: URL): NextResponse {
  const res = NextResponse.redirect(url);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/library");

  if (!code) {
    return noStoreRedirect(new URL(`/login?error=missing_code`, origin));
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return noStoreRedirect(new URL(`/login?error=auth_unavailable`, origin));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return noStoreRedirect(new URL(`/login?error=exchange_failed`, origin));
  }

  return noStoreRedirect(new URL(next, origin));
}
