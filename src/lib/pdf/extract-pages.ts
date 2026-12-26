const MAX_EXTRACTED_CHARS = 140_000;

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

interface PdfPageLike {
  getTextContent(): Promise<{ items: PdfTextItemLike[] }>;
}

interface PdfDocLike {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageLike>;
}

// Cache parsed PDF documents per ArrayBuffer so transforming 12 chapters only parses once.
const docCache = new WeakMap<ArrayBuffer, Promise<PdfDocLike>>();

async function loadPdfDocument(pdfBytes: ArrayBuffer): Promise<PdfDocLike> {
  const existing = docCache.get(pdfBytes);
  if (existing) return existing;

  const loader = (async () => {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const copy = pdfBytes.slice(0);
    const task = pdfjs.getDocument({ data: new Uint8Array(copy) });
    return (await task.promise) as unknown as PdfDocLike;
  })();

  docCache.set(pdfBytes, loader);
  try {
    return await loader;
  } catch (err) {
    docCache.delete(pdfBytes);
    throw err;
  }
}

function itemsToCleanLines(items: PdfTextItemLike[]): string {
  const lines: string[] = [];
  let currentLine = "";
  let prevY: number | null = null;

  for (const item of items) {
    const raw = typeof item.str === "string" ? item.str : "";
    if (!raw && !item.hasEOL) continue;
    const y: number | null =
      Array.isArray(item.transform) && typeof item.transform[5] === "number"
        ? Math.round(item.transform[5] / 2) * 2
        : prevY;

    const lineBreak = item.hasEOL || (prevY !== null && y !== null && Math.abs(y - prevY) >= 4);
    if (raw) {
      if (currentLine && !currentLine.endsWith(" ") && !raw.startsWith(" ")) {
        currentLine += " ";
      }
      currentLine += raw;
    }
    if (lineBreak) {
      const trimmed = currentLine.replace(/\s+/g, " ").trim();
      if (trimmed) lines.push(trimmed);
      currentLine = "";
    }
    prevY = y;
  }

  const tail = currentLine.replace(/\s+/g, " ").trim();
  if (tail) lines.push(tail);
  return lines.join("\n");
}

/**
 * Extracts page-anchored plain text for [pageStart - 1, pageEnd + 1]
 * directly in the browser using the already-bundled pdfjs-dist worker.
 */
export async function extractPdfPageRangeText(
  pdfBytes: ArrayBuffer,
  pageStart: number,
  pageEnd: number,
  contextPadding = 1,
): Promise<string> {
  const doc = await loadPdfDocument(pdfBytes);
  const start = Math.max(1, Math.min(doc.numPages, Math.floor(pageStart) - contextPadding));
  const end = Math.max(start, Math.min(doc.numPages, Math.ceil(pageEnd) + contextPadding));

  const chunks: string[] = [];
  let total = 0;

  for (let p = start; p <= end; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const pageText = itemsToCleanLines(content.items);
    if (!pageText) continue;
    const block = `=== PAGE ${p} ===\n${pageText}`;
    if (total + block.length > MAX_EXTRACTED_CHARS) {
      const remaining = Math.max(0, MAX_EXTRACTED_CHARS - total);
      if (remaining > 200) {
        chunks.push(block.slice(0, remaining));
      }
      break;
    }
    chunks.push(block);
    total += block.length + 2;
  }

  return chunks.join("\n\n");
}
