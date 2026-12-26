import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { UpdatePaperVisibilitySchema } from "@/lib/schemas/saas";
import { safeExportSlug } from "@/lib/export/edition-export";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function GET(
  _req: Request,
  context: { params: Promise<{ editionId: string }> },
) {
  const { editionId } = await context.params;
  if (!UuidSchema.safeParse(editionId).success) {
    return NextResponse.json({ error: "Invalid edition ID" }, { status: 400 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [edRes, secRes, progRes, jobRes] = await Promise.all([
    supabase
      .from("editions")
      .select("id, paper_id, owner_id, pdf_hash, outline_json, status, total_sections, completed_sections_count, updated_at, papers(id, title, arxiv_id, storage_path, visibility, share_slug)")
      .eq("id", editionId)
      .eq("owner_id", user.id)
      .maybeSingle(),
    supabase
      .from("edition_sections")
      .select("section_id, blocks_json")
      .eq("edition_id", editionId)
      .eq("owner_id", user.id),
    supabase
      .from("reading_progress")
      .select("active_section_id, completed_sections, scroll_pct, depth_mode, last_opened_at")
      .eq("user_id", user.id)
      .eq("edition_id", editionId)
      .maybeSingle(),
    supabase
      .from("transform_jobs")
      .select("id, section_ids, completed_ids, failed_ids, status, updated_at")
      .eq("edition_id", editionId)
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (edRes.error || !edRes.data) {
    return NextResponse.json({ error: "Edition not found" }, { status: 404 });
  }

  const paper = Array.isArray(edRes.data.papers) ? edRes.data.papers[0] : edRes.data.papers;
  let signedPdfUrl: string | null = null;
  if (paper?.storage_path) {
    const signed = await supabase.storage
      .from("papers-private")
      .createSignedUrl(paper.storage_path, 3600);
    if (!signed.error && signed.data?.signedUrl) {
      signedPdfUrl = signed.data.signedUrl;
    }
  }

  return NextResponse.json({
    editionId: edRes.data.id,
    paperId: edRes.data.paper_id,
    pdfHash: edRes.data.pdf_hash,
    outline: edRes.data.outline_json,
    status: edRes.data.status,
    totalSections: edRes.data.total_sections,
    completedSectionsCount: edRes.data.completed_sections_count,
    paper,
    sections: (secRes.data ?? []).map((s) => ({
      sectionId: s.section_id,
      blocks: s.blocks_json,
    })),
    progress: progRes.data ?? null,
    latestJob: jobRes.data ?? null,
    signedPdfUrl,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ editionId: string }> },
) {
  const { editionId } = await context.params;
  if (!UuidSchema.safeParse(editionId).success) {
    return NextResponse.json({ error: "Invalid edition ID" }, { status: 400 });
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
  const parsed = UpdatePaperVisibilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid visibility setting" }, { status: 400 });
  }

  const { data: ed } = await supabase
    .from("editions")
    .select("paper_id, papers(id, title, arxiv_id, share_slug)")
    .eq("id", editionId)
    .eq("owner_id", user.id)
    .maybeSingle();

  const paper = ed && (Array.isArray(ed.papers) ? ed.papers[0] : ed.papers);
  if (!paper) {
    return NextResponse.json({ error: "Edition not found" }, { status: 404 });
  }

  // Enforce copyright boundary: only open-access arXiv papers can generate public/unlisted links
  if (parsed.data.visibility !== "private" && !paper.arxiv_id) {
    return NextResponse.json(
      {
        error: "Only open-access arXiv editions can be shared publicly. Uploaded PDFs remain strictly private.",
        code: "SHARE_RESTRICTED",
      },
      { status: 403 },
    );
  }

  const nextSlug =
    parsed.data.visibility === "private"
      ? paper.share_slug
      : paper.share_slug ||
        `${safeExportSlug(paper.title).slice(0, 32)}-${randomBytes(4).toString("hex")}`;

  const { data: updated, error } = await supabase
    .from("papers")
    .update({
      visibility: parsed.data.visibility,
      share_slug: nextSlug,
      updated_at: new Date().toISOString(),
    })
    .eq("id", paper.id)
    .eq("owner_id", user.id)
    .select("visibility, share_slug")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: "Could not update sharing settings" }, { status: 500 });
  }

  return NextResponse.json({
    visibility: updated.visibility,
    shareSlug: updated.share_slug,
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ editionId: string }> },
) {
  const { editionId } = await context.params;
  if (!UuidSchema.safeParse(editionId).success) {
    return NextResponse.json({ error: "Invalid edition ID" }, { status: 400 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: ed } = await supabase
    .from("editions")
    .select("paper_id, papers(id, storage_path)")
    .eq("id", editionId)
    .eq("owner_id", user.id)
    .maybeSingle();

  const paper = ed && (Array.isArray(ed.papers) ? ed.papers[0] : ed.papers);
  if (!paper) {
    return NextResponse.json({ error: "Edition not found" }, { status: 404 });
  }

  if (paper.storage_path && paper.storage_path.startsWith(`${user.id}/`)) {
    await supabase.storage.from("papers-private").remove([paper.storage_path]);
  }

  const { error } = await supabase
    .from("papers")
    .delete()
    .eq("id", paper.id)
    .eq("owner_id", user.id);

  if (error) {
    return NextResponse.json({ error: "Could not delete paper" }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
