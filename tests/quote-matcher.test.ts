import { describe, expect, it } from "vitest";
import {
  normalizePdfText,
  matchQuoteToSpans,
  type TextSpanInput,
} from "@/lib/pdf/quote-matcher";

describe("quote-matcher", () => {
  it("normalizes LaTeX ligatures, line-break hyphens, and collapses whitespace", () => {
    expect(normalizePdfText("efﬁcient   multi-\nhead  at­ten­tion")).toBe(
      "efficient multihead attention",
    );
  });

  it("matches a quote spanning multiple fragmented PDF text spans", () => {
    const spans: TextSpanInput[] = [
      { str: "We compute the attention ", transform: [10, 0, 0, 10, 72, 700], width: 120, height: 10 },
      { str: "func-", transform: [10, 0, 0, 10, 194, 700], width: 25, height: 10 },
      { str: "tion on a set of queries ", transform: [10, 0, 0, 10, 72, 686], width: 120, height: 10 },
      { str: "simultaneously.", transform: [10, 0, 0, 10, 194, 686], width: 70, height: 10 },
    ];
    const result = matchQuoteToSpans(
      "We compute the attention function on a set of queries simultaneously.",
      4,
      spans,
      792,
    );
    expect(result.matched).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(0.8);
    expect(result.boxes.length).toBeGreaterThanOrEqual(2);
    // PDF origin is bottom-left; top should convert cleanly using pageHeight
    expect(result.boxes[0].top).toBeCloseTo(792 - 700 - 10, 0);
  });

  it("falls back to approxPageOnly when quote does not exist on the page", () => {
    const spans: TextSpanInput[] = [
      { str: "Totally unrelated bibliography text.", transform: [10, 0, 0, 10, 72, 500], width: 160, height: 10 },
    ];
    const result = matchQuoteToSpans(
      "Scaled dot product attention divides by sqrt dk.",
      2,
      spans,
      792,
    );
    expect(result.matched).toBe(false);
    if (!result.matched) {
      expect(result.approxPageOnly).toBe(true);
      expect(result.boxes).toEqual([]);
      expect(result.page).toBe(2);
    }
  });
});
