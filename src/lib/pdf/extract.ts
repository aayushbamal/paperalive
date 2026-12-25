"use client";

export interface ExtractedPage {
  page: number;
  text: string;
}

export interface ExtractedPdfResult {
  pdfHash: string;
  pageCount: number;
  pages: ExtractedPage[];
  bytes: ArrayBuffer;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_PARSED_PAGES = 40;
const MAX_TOTAL_CHARS = 78_000;
const MAX_PAGE_CHARS = 18_000;

export function hasPdfMagicHeader(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 5) return false;
  const header = new Uint8Array(bytes, 0, 5);
  return (
    header[0] === 0x25 && // %
    header[1] === 0x50 && // P
    header[2] === 0x44 && // D
    header[3] === 0x46 && // F
    header[4] === 0x2d // -
  );
}

async function sha256Hex(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function prioritizePages(pages: ExtractedPage[]): ExtractedPage[] {
  const keywords = /abstract|method|model|algorithm|equation|formulation|theorem|attention|gradient|oscillat|equilibrium|epidemic|result|conclusion/i;
  const scored = pages.map((p) => ({
    ...p,
    score:
      (p.page <= 2 ? 4 : 0) +
      (keywords.test(p.text) ? 3 : 0) +
      (/[=∑∫∂∇αβγλμ]/.test(p.text) ? 2 : 0) -
      (/^(references|bibliography|acknowledg)/i.test(p.text.trim()) ? 5 : 0),
  }));

  // Keep highest-signal pages within total char cap, then restore page order
  const selected: ExtractedPage[] = [];
  let usedChars = 0;
  for (const item of [...scored].sort((a, b) => b.score - a.score || a.page - b.page)) {
    const trimmed = item.text.slice(0, MAX_PAGE_CHARS);
    if (!trimmed.trim()) continue;
    if (usedChars + trimmed.length > MAX_TOTAL_CHARS && selected.length >= 2) continue;
    selected.push({ page: item.page, text: trimmed });
    usedChars += trimmed.length;
    if (selected.length >= MAX_PARSED_PAGES) break;
  }
  return selected.sort((a, b) => a.page - b.page);
}

export async function extractPdfInBrowser(bytes: ArrayBuffer): Promise<ExtractedPdfResult> {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("PDF exceeds the 15 MB limit. Try a smaller paper or excerpt.");
  }
  if (!hasPdfMagicHeader(bytes)) {
    throw new Error("That file doesn't look like a valid PDF document.");
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  // Copy buffer because pdf.js may detach/transfer it to the worker
  const copy = bytes.slice(0);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(copy) }).promise;
  const pageCount = doc.numPages;
  const pagesToRead = Math.min(pageCount, MAX_PARSED_PAGES);
  const rawPages: ExtractedPage[] = [];
  let totalChars = 0;

  for (let p = 1; p <= pagesToRead; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = tc.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    totalChars += text.length;
    rawPages.push({ page: p, text });
  }

  if (totalChars < 80) {
    throw new Error(
      "This PDF appears to be scanned images with no selectable text. PaperAlive v1 requires text-based PDFs.",
    );
  }

  const prioritized = prioritizePages(rawPages);
  const hashInput = "v1.0:" + prioritized.map((p) => `${p.page}:${p.text}`).join("\n");
  const pdfHash = await sha256Hex(hashInput);

  return { pdfHash, pageCount, pages: prioritized, bytes };
}
