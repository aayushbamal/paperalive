import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { CreateTransformJobSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("transform_jobs")
    .select("id, edition_id, section_ids, completed_ids, failed_ids, status, created_at, updated_at")
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: "Could not load jobs" }, { status: 500 });
  }

  return NextResponse.json({ jobs: data ?? [] });
}

export async function POST(req: Request) {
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

  const parsed = CreateTransformJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job payload" }, { status: 400 });
  }

  const { editionId, sectionIds } = parsed.data;
  const uniqueSections = Array.from(new Set(sectionIds));

  const { data: job, error } = await supabase
    .from("transform_jobs")
    .insert({
      owner_id: user.id,
      edition_id: editionId,
      section_ids: uniqueSections,
      completed_ids: [],
      failed_ids: [],
      status: "processing",
    })
    .select("id, edition_id, section_ids, completed_ids, failed_ids, status, updated_at")
    .single();

  if (error || !job) {
    return NextResponse.json({ error: "Could not create job" }, { status: 500 });
  }

  await supabase
    .from("editions")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", editionId)
    .eq("owner_id", user.id);

  return NextResponse.json({ job }, { status: 201 });
}
