import { NextResponse } from "next/server";
import {
  buildArxivPdfUrl,
  isAllowedArxivRedirect,
  validateArxivId,
} from "@/lib/security/arxiv";

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 15_000;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function hasPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (bytes[i] !== PDF_MAGIC[i]) return false;
  }
  return true;
}

async function readStreamWithLimit(
  res: Response,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false }> {
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.byteLength > maxBytes ? { ok: false } : { ok: true, bytes: buf };
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false };
      }
      chunks.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    throw err;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: merged };
}

export async function handleFetchArxiv(
  req: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  let rawId = "";
  try {
    rawId = new URL(req.url).searchParams.get("id") ?? "";
  } catch {
    return NextResponse.json(
      { error: "Malformed request URL", code: "INVALID_REQUEST" },
      { status: 400 },
    );
  }
  const arxivId = validateArxivId(rawId);
  if (!arxivId) {
    return NextResponse.json(
      { error: "Invalid arXiv ID or URL", code: "INVALID_ARXIV_ID" },
      { status: 400 },
    );
  }

  let currentUrl = buildArxivPdfUrl(arxivId);
  let upstream: Response | null = null;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetchImpl(currentUrl, {
        method: "GET",
        redirect: "manual",
        headers: { Accept: "application/pdf" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (REDIRECT_STATUSES.has(res.status)) {
        if (hop >= MAX_REDIRECTS) {
          return NextResponse.json(
            { error: "Too many redirects from arXiv", code: "TOO_MANY_REDIRECTS" },
            { status: 502 },
          );
        }
        const location = res.headers.get("location");
        if (!location) {
          return NextResponse.json(
            { error: "Redirect missing Location header", code: "INVALID_REDIRECT" },
            { status: 502 },
          );
        }
        let resolved: string;
        try {
          resolved = new URL(location, currentUrl).toString();
        } catch {
          return NextResponse.json(
            { error: "Malformed redirect URL", code: "DISALLOWED_REDIRECT" },
            { status: 403 },
          );
        }
        if (!isAllowedArxivRedirect(resolved)) {
          return NextResponse.json(
            { error: "Disallowed redirect target", code: "DISALLOWED_REDIRECT" },
            { status: 403 },
          );
        }
        currentUrl = resolved;
        continue;
      }
      upstream = res;
      break;
    }
  } catch {
    return NextResponse.json(
      { error: "Failed to reach arXiv within timeout", code: "UPSTREAM_FETCH_ERROR" },
      { status: 502 },
    );
  }

  if (!upstream) {
    return NextResponse.json(
      { error: "No response received from arXiv", code: "UPSTREAM_FETCH_ERROR" },
      { status: 502 },
    );
  }
  if (!upstream.ok) {
    const status = upstream.status === 404 ? 404 : 502;
    return NextResponse.json(
      {
        error: status === 404 ? "Paper not found on arXiv" : "arXiv returned an error",
        code: status === 404 ? "NOT_FOUND" : "UPSTREAM_ERROR",
      },
      { status },
    );
  }

  const contentLengthHeader = upstream.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_PDF_BYTES) {
      await upstream.body?.cancel().catch(() => undefined);
      return NextResponse.json(
        { error: "PDF exceeds the 15 MB size limit", code: "PDF_TOO_LARGE" },
        { status: 413 },
      );
    }
  }

  let bodyResult: { ok: true; bytes: Uint8Array } | { ok: false };
  try {
    bodyResult = await readStreamWithLimit(upstream, MAX_PDF_BYTES);
  } catch {
    return NextResponse.json(
      { error: "Error reading PDF stream from arXiv", code: "UPSTREAM_STREAM_ERROR" },
      { status: 502 },
    );
  }
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: "PDF exceeds the 15 MB size limit", code: "PDF_TOO_LARGE" },
      { status: 413 },
    );
  }
  if (!hasPdfMagic(bodyResult.bytes)) {
    return NextResponse.json(
      { error: "Fetched file is not a valid PDF", code: "INVALID_PDF" },
      { status: 502 },
    );
  }

  const pdfPayload = new ArrayBuffer(bodyResult.bytes.byteLength);
  new Uint8Array(pdfPayload).set(bodyResult.bytes);
  return new Response(pdfPayload, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
