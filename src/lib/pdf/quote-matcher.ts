export interface TextSpanInput {
  str: string;
  transform: number[]; // pdf.js [scaleX, skewY, skewX, scaleY, tx, ty]
  width: number;
  height: number;
}

export interface HighlightBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type MatchResult =
  | {
      page: number;
      matched: true;
      confidence: number;
      boxes: HighlightBox[];
    }
  | {
      page: number;
      matched: false;
      approxPageOnly: true;
      confidence: number;
      boxes: [];
    };

export function normalizePdfText(input: string): string {
  return input
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\u00AD/g, "") // soft hyphen
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/-\s*\r?\n\s*/g, "") // de-hyphenate line breaks
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeSpanKeepWordBoundary(raw: string): { norm: string; endsWithHyphen: boolean } {
  const cleaned = raw
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\u00AD/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .toLowerCase();
  const endsWithHyphen = /-$/.test(cleaned.trimEnd());
  const norm = (endsWithHyphen ? cleaned.trimEnd().slice(0, -1) : cleaned).replace(/\s+/g, " ");
  return { norm, endsWithHyphen };
}

function tokenOverlap(targetTokens: string[], windowTokens: string[]): number {
  if (targetTokens.length === 0) return 0;
  const set = new Set(windowTokens);
  let hits = 0;
  for (const t of targetTokens) {
    if (set.has(t)) hits += 1;
  }
  return hits / targetTokens.length;
}

export function matchQuoteToSpans(
  quote: string,
  page: number,
  spans: TextSpanInput[],
  pageHeight: number,
): MatchResult {
  const target = normalizePdfText(quote);
  if (!target || spans.length === 0) {
    return { page, matched: false, approxPageOnly: true, confidence: 0, boxes: [] };
  }

  // Build normalized concatenated string with per-span char ranges
  const ranges: Array<{ start: number; end: number; span: TextSpanInput }> = [];
  let joined = "";
  let prevHyphen = false;

  for (const span of spans) {
    const { norm, endsWithHyphen } = normalizeSpanKeepWordBoundary(span.str);
    if (!norm) continue;
    const needsSpace = joined.length > 0 && !prevHyphen && !joined.endsWith(" ") && !norm.startsWith(" ");
    if (needsSpace) joined += " ";
    const trimmedStart = joined.length;
    const piece = norm.replace(/^\s+/, "");
    joined += piece;
    ranges.push({ start: trimmedStart, end: joined.length, span });
    prevHyphen = endsWithHyphen;
  }

  const collapsed = joined.replace(/\s+/g, " ").trim();
  // Exact normalized substring hit
  const exactIdx = joined.indexOf(target);
  if (exactIdx !== -1) {
    const hitEnd = exactIdx + target.length;
    const matchedSpans = ranges.filter((r) => r.end > exactIdx && r.start < hitEnd);
    if (matchedSpans.length > 0) {
      return {
        page,
        matched: true,
        confidence: 1,
        boxes: spansToBoxes(matchedSpans.map((m) => m.span), pageHeight),
      };
    }
  }

  // Also test collapsed exact substring ignoring extra single spaces
  const targetNoSpace = target.replace(/[^a-z0-9]/g, "");
  if (targetNoSpace.length >= 10 && collapsed.replace(/[^a-z0-9]/g, "").includes(targetNoSpace)) {
    const fuzzySpans = findBestTokenWindow(target, ranges);
    if (fuzzySpans && fuzzySpans.confidence >= 0.72) {
      return {
        page,
        matched: true,
        confidence: Math.max(0.85, fuzzySpans.confidence),
        boxes: spansToBoxes(fuzzySpans.spans, pageHeight),
      };
    }
  }

  // Token-window fallback for LaTeX-fragmented PDFs
  const best = findBestTokenWindow(target, ranges);
  if (best && best.confidence >= 0.72) {
    return {
      page,
      matched: true,
      confidence: best.confidence,
      boxes: spansToBoxes(best.spans, pageHeight),
    };
  }

  return {
    page,
    matched: false,
    approxPageOnly: true,
    confidence: best?.confidence ?? 0,
    boxes: [],
  };
}

function findBestTokenWindow(
  target: string,
  ranges: Array<{ start: number; end: number; span: TextSpanInput }>,
): { confidence: number; spans: TextSpanInput[] } | null {
  const targetTokens = target.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (targetTokens.length === 0 || ranges.length === 0) return null;

  const spanTokens = ranges.map((r) =>
    normalizePdfText(r.span.str)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2),
  );

  let bestScore = 0;
  let bestRange: [number, number] | null = null;
  const maxWin = Math.min(ranges.length, Math.max(6, targetTokens.length * 2));

  for (let i = 0; i < ranges.length; i++) {
    const collected: string[] = [];
    for (let j = i; j < Math.min(ranges.length, i + maxWin); j++) {
      collected.push(...spanTokens[j]);
      if (collected.length < Math.ceil(targetTokens.length * 0.6)) continue;
      const score = tokenOverlap(targetTokens, collected);
      if (score > bestScore) {
        bestScore = score;
        bestRange = [i, j];
        if (score >= 0.99) break;
      }
      if (collected.length > targetTokens.length * 2.2) break;
    }
    if (bestScore >= 0.99) break;
  }

  if (!bestRange) return null;
  return {
    confidence: Number(bestScore.toFixed(2)),
    spans: ranges.slice(bestRange[0], bestRange[1] + 1).map((r) => r.span),
  };
}

function spansToBoxes(spans: TextSpanInput[], pageHeight: number): HighlightBox[] {
  // Merge adjacent spans on the same horizontal baseline for clean continuous glow
  const raw = spans
    .filter((s) => s.width > 0 || s.height > 0)
    .map((s) => {
      const tx = s.transform[4] ?? 0;
      const ty = s.transform[5] ?? 0;
      const h = Math.max(s.height || Math.abs(s.transform[3]) || 10, 6);
      const top = pageHeight - ty - h;
      return { left: tx, top, width: Math.max(s.width, 4), height: h };
    });

  const merged: HighlightBox[] = [];
  for (const box of raw) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.top - box.top) < 4 && box.left >= prev.left - 4) {
      const right = Math.max(prev.left + prev.width, box.left + box.width);
      prev.width = right - prev.left;
      prev.height = Math.max(prev.height, box.height);
    } else {
      merged.push({ ...box });
    }
  }
  return merged;
}
