import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { TickTransformJobSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function PATCH(
  req: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  if (!UuidSchema.safeParse(jobId).success) {
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }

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
  const parsed = TickTransformJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job update" }, { status: 400 });
  }

  const { data: job } = await supabase
    .from("transform_jobs")
    .select("id, edition_id, section_ids, completed_ids, failed_ids, status")
    .eq("id", jobId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const completed = new Set<string>(job.completed_ids ?? []);
  const failed = new Set<string>(job.failed_ids ?? []);
  if (parsed.data.outcome === "completed") {
    completed.add(parsed.data.sectionId);
    failed.delete(parsed.data.sectionId);

    if (parsed.data.blocks && parsed.data.blocks.length > 0) {
      await supabase.from("edition_sections").upsert(
        {
          edition_id: job.edition_id,
          owner_id: user.id,
          section_id: parsed.data.sectionId,
          blocks_json: parsed.data.blocks,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "edition_id,section_id" },
      );
    }
  } else {
    failed.add(parsed.data.sectionId);
  }

  const totalDone = completed.size + failed.size;
  const targetTotal = (job.section_ids ?? []).length;
  const nextStatus =
    totalDone >= targetTotal
      ? failed.size === 0
        ? "completed"
        : completed.size > 0
          ? "partial"
          : "failed"
      : "processing";

  const { data: updatedJob, error: jobErr } = await supabase
    .from("transform_jobs")
    .update({
      completed_ids: Array.from(completed),
      failed_ids: Array.from(failed),
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id)
    .eq("owner_id", user.id)
    .select("id, edition_id, section_ids, completed_ids, failed_ids, status, updated_at")
    .single();

  if (jobErr || !updatedJob) {
    return NextResponse.json({ error: "Could not update job" }, { status: 500 });
  }

  // Recompute edition completion count cleanly
  const { count } = await supabase
    .from("edition_sections")
    .select("id", { count: "exact", head: true })
    .eq("edition_id", job.edition_id)
    .eq("owner_id", user.id);

  const { data: ed } = await supabase
    .from("editions")
    .select("total_sections")
    .eq("id", job.edition_id)
    .eq("owner_id", user.id)
    .maybeSingle();

  const completedCount = count ?? completed.size;
  const totalSections = ed?.total_sections ?? targetTotal;
  const edStatus =
    completedCount >= totalSections && totalSections > 0
      ? "ready"
      : nextStatus === "failed"
        ? "failed"
        : "processing";

  await supabase
    .from("editions")
    .update({
      completed_sections_count: completedCount,
      status: edStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.edition_id)
    .eq("owner_id", user.id);

  return NextResponse.json({ job: updatedJob, completedCount, editionStatus: edStatus });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  if (!UuidSchema.safeParse(jobId).success) {
    return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  await supabase
    .from("transform_jobs")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("owner_id", user.id);

  return NextResponse.json({ cancelled: true });
}
