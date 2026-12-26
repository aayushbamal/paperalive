import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { UpdateProfileSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [{ data: profile }, { count: paperCount }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, display_name, plan, created_at")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("papers")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id),
  ]);

  return NextResponse.json({
    email: user.email ?? "",
    displayName: profile?.display_name ?? "",
    plan: profile?.plan ?? "free",
    createdAt: profile?.created_at ?? user.created_at,
    paperCount: paperCount ?? 0,
  });
}

export async function PATCH(req: Request) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid display name" }, { status: 400 });
  }

  const { error } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      display_name: parsed.data.displayName,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  }

  return NextResponse.json({ displayName: parsed.data.displayName });
}
