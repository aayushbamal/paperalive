import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Creates a fresh per-request Supabase SSR client (Fluid-compute safe — never module-scoped).
 * Returns null when Supabase env vars are absent so showcase/offline routes stay functional.
 */
export async function createServerSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called inside a Server Component; src/proxy.ts handles cookie refresh.
        }
      },
    },
  });
}

/**
 * Verifies the active session via getUser() for server-side mutations & protected pages.
 * Never trusts raw getSession() cookie data.
 */
export async function getAuthenticatedUser() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { supabase: null, user: null };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) {
    return { supabase, user: null };
  }
  return { supabase, user: data.user };
}
