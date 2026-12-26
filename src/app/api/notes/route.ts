import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { CreateMarginNoteSchema } from "@/lib/schemas/saas";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function GET(req: Request) {
  const editionId = new URL(req.url).searchParams.get("editionId") ?? "";
  if (!UuidSchema.safeParse(editionId).success) {
    return NextResponse.json({ error: "Valid editionId required" }, { status: 400 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("margin_notes")
    .select("id, section_id, block_id, page, note_text, created_at, updated_at")
    .eq("user_id", user.id)
    .eq("edition_id", editionId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load notes" }, { status: 500 });
  }

  return NextResponse.json({ notes: data ?? [] });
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

  const parsed = CreateMarginNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid note payload" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("margin_notes")
    .insert({
      user_id: user.id,
      edition_id: parsed.data.editionId,
      section_id: parsed.data.sectionId,
      block_id: parsed.data.blockId ?? null,
      page: parsed.data.page ?? null,
      note_text: parsed.data.noteText,
    })
    .select("id, section_id, block_id, page, note_text, created_at, updated_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not save note" }, { status: 500 });
  }

  return NextResponse.json({ note: data }, { status: 201 });
}

export async function DELETE(req: Request) {
  const noteId = new URL(req.url).searchParams.get("id") ?? "";
  if (!UuidSchema.safeParse(noteId).success) {
    return NextResponse.json({ error: "Valid note id required" }, { status: 400 });
  }

  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { error } = await supabase
    .from("margin_notes")
    .delete()
    .eq("id", noteId)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: "Could not delete note" }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
