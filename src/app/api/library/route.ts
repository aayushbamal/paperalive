import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { SaveLibraryEditionSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase) {
    return NextResponse.json({ error: "Account services unavailable", code: "SUPABASE_UNCONFIGURED" }, { status: 503 });
  }
  if (!user) {
    return NextResponse.json({ error: "Authentication required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const [editionsRes, progressRes, jobsRes] = await Promise.all([
    supabase
      .from("editions")
      .select("id, paper_id, pdf_hash, status, total_sections, completed_sections_count, updated_at, papers(id, title, subtitle, authors, venue_or_year, domain_label, page_count, arxiv_id, storage_path, visibility, share_slug, updated_at)")
      .eq("owner_id", user.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("reading_progress")
      .select("edition_id, active_section_id, completed_sections, scroll_pct, depth_mode, last_opened_at")
      .eq("user_id", user.id),
    supabase
      .from("transform_jobs")
      .select("id, edition_id, section_ids, completed_ids, failed_ids, status, updated_at")
      .eq("owner_id", user.id)
      .in("status", ["queued", "processing", "partial"]),
  ]);

  if (editionsRes.error) {
    return NextResponse.json({ error: "Could not load library" }, { status: 500 });
  }

  const progressMap = new Map(
    (progressRes.data ?? []).map((p) => [p.edition_id, p]),
  );
  const jobMap = new Map(
    (jobsRes.data ?? []).map((j) => [j.edition_id, j]),
  );

  const items = (editionsRes.data ?? []).map((ed) => {
    const paper = Array.isArray(ed.papers) ? ed.papers[0] : ed.papers;
    return {
      editionId: ed.id,
      paperId: ed.paper_id,
      pdfHash: ed.pdf_hash,
      status: ed.status,
      totalSections: ed.total_sections,
      completedSectionsCount: ed.completed_sections_count,
      updatedAt: ed.updated_at,
      paper,
      progress: progressMap.get(ed.id) ?? null,
      activeJob: jobMap.get(ed.id) ?? null,
    };
  });

  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase) {
    return NextResponse.json({ error: "Account services unavailable", code: "SUPABASE_UNCONFIGURED" }, { status: 503 });
  }
  if (!user) {
    return NextResponse.json({ error: "Authentication required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SaveLibraryEditionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid library payload", issues: parsed.error.issues.slice(0, 8) },
      { status: 400 },
    );
  }

  const { arxivId, pdfHash, outline, storagePath, sections } = parsed.data;
  const safeStoragePath =
    storagePath && storagePath.startsWith(`${user.id}/`) ? storagePath : null;

  // 1) Upsert paper row scoped to owner + pdf_hash
  const { data: paper, error: paperErr } = await supabase
    .from("papers")
    .upsert(
      {
        owner_id: user.id,
        arxiv_id: arxivId ?? null,
        pdf_hash: pdfHash,
        title: outline.meta.title.slice(0, 240),
        subtitle: outline.meta.subtitle ?? null,
        authors: outline.meta.authors ?? "",
        venue_or_year: outline.meta.venueOrYear ?? "",
        domain_label: outline.meta.domainLabel ?? "",
        page_count: outline.meta.pageCount,
        storage_path: safeStoragePath,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,pdf_hash" },
    )
    .select("id, visibility, share_slug, storage_path")
    .single();

  if (paperErr || !paper) {
    return NextResponse.json({ error: "Could not save paper metadata" }, { status: 500 });
  }

  // 2) Upsert edition row
  const totalSections = outline.sections.length;
  const completedCount = sections.filter((s) => s.blocks.length > 0).length;
  const status =
    completedCount >= totalSections && totalSections > 0
      ? "ready"
      : completedCount > 0
        ? "processing"
        : "draft";

  const { data: edition, error: edErr } = await supabase
    .from("editions")
    .upsert(
      {
        paper_id: paper.id,
        owner_id: user.id,
        pdf_hash: pdfHash,
        outline_json: outline,
        status,
        total_sections: totalSections,
        completed_sections_count: completedCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "paper_id" },
    )
    .select("id, status, completed_sections_count")
    .single();

  if (edErr || !edition) {
    return NextResponse.json({ error: "Could not save edition" }, { status: 500 });
  }

  // 3) Upsert any completed sections
  const nonEmpty = sections.filter((s) => s.blocks.length > 0);
  if (nonEmpty.length > 0) {
    const { error: secErr } = await supabase.from("edition_sections").upsert(
      nonEmpty.map((s) => ({
        edition_id: edition.id,
        owner_id: user.id,
        section_id: s.sectionId,
        blocks_json: s.blocks,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "edition_id,section_id" },
    );
    if (secErr) {
      return NextResponse.json({ error: "Could not save edition chapters" }, { status: 500 });
    }
  }

  return NextResponse.json({
    paperId: paper.id,
    editionId: edition.id,
    status: edition.status,
    visibility: paper.visibility,
    shareSlug: paper.share_slug,
    storagePath: paper.storage_path,
  });
}
