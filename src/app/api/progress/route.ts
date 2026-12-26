import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { UpdateProgressSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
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

  const parsed = UpdateProgressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid progress payload" }, { status: 400 });
  }

  const { editionId, activeSectionId, completedSections, scrollPct, depthMode } =
    parsed.data;

  const { error } = await supabase.from("reading_progress").upsert(
    {
      user_id: user.id,
      edition_id: editionId,
      active_section_id: activeSectionId,
      completed_sections: Array.from(new Set(completedSections)),
      scroll_pct: scrollPct,
      depth_mode: depthMode,
      last_opened_at: new Date().toISOString(),
    },
    { onConflict: "user_id,edition_id" },
  );

  if (error) {
    return NextResponse.json({ error: "Could not save reading progress" }, { status: 500 });
  }

  return NextResponse.json({ saved: true });
}
