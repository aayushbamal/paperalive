import { NextResponse } from "next/server";
import { hashPdfBytes } from "@/lib/ai/gemini-pdf";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];

function hasPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  return PDF_MAGIC.every((b, idx) => bytes[idx] === b);
}

export async function POST(req: Request) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file)) {
    return NextResponse.json({ error: "PDF file field required" }, { status: 400 });
  }

  const bytes = new Uint8Array(await (file as File).arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PDF_BYTES) {
    return NextResponse.json({ error: "PDF must be between 1 byte and 15 MB" }, { status: 413 });
  }
  if (!hasPdfMagic(bytes)) {
    return NextResponse.json({ error: "File is not a valid PDF" }, { status: 400 });
  }

  const pdfHash = hashPdfBytes(bytes);
  const storagePath = `${user.id}/${pdfHash}.pdf`;

  const { error } = await supabase.storage
    .from("papers-private")
    .upload(storagePath, bytes, {
      contentType: "application/pdf",
      upsert: true,
    });

  if (error) {
    return NextResponse.json({ error: "Could not upload private PDF" }, { status: 500 });
  }

  return NextResponse.json({ storagePath, pdfHash }, { status: 201 });
}
