import { describe, expect, it } from "vitest";
import {
  buildEditionHtml,
  buildEditionJson,
  buildEditionMarkdown,
  buildPptxSlidePlan,
  safeExportSlug,
} from "@/lib/export/edition-export";
import type { InteractiveEdition } from "@/lib/schemas/edition";

const SAMPLE_EDITION: InteractiveEdition = {
  schemaVersion: "2.0",
  id: "sample-db",
  arxivId: "2401.00001",
  meta: {
    title: "Multi-Model Storage Engines",
    subtitle: "Balancing read latency, write amplification, and range scans.",
    authors: "A. Researcher & B. Engineer",
    venueOrYear: "VLDB 2026",
    domain: "cs_ml",
    domainLabel: "Databases / Systems",
    pageCount: 12,
    abstractHook: "Compares B+Trees and LSM-Trees across realistic mixed workloads.",
    keyContribution: "Identifies exact crossover thresholds for leveled vs size-tiered compaction.",
  },
  glossary: [
    {
      term: "Write Amplification",
      shortDef: "Physical bytes flushed divided by logical bytes written.",
      analogy: "Re-copying an entire notebook whenever you add a sentence.",
      page: 2,
    },
  ],
  sections: [
    {
      id: "sec-1",
      number: "1",
      title: "Storage Layout Fundamentals",
      kicker: "Foundations",
      pageStart: 1,
      pageEnd: 3,
      summary: "How page trees and merge trees organize keys on disk.",
      readMinutes: 4,
      blocks: [
        {
          id: "p1",
          type: "prose",
          heading: "Random vs Sequential Writes",
          page: 1,
          quote: "Every disk seek has a cost you can measure directly.",
          sidenote: "NVMe SSDs still reward sequential append patterns via lower GC pressure.",
          depth: {
            intuition: "Intuition paragraph alpha.\n\nIntuition paragraph beta.",
            standard:
              "Standard paragraph one explaining in-place B+Tree updates.\n\nStandard paragraph two covering immutable SSTable flushes verbatim.",
            deep: "Deep formal analysis of O(log_B N) I/O bounds and compaction ratios.",
          },
        },
        {
          id: "eq1",
          type: "symbol_equation",
          label: "Bloom Filter False Positive Rate",
          latex: "p \\approx e^{-(m/n)(\\ln 2)^2}",
          page: 2,
          summary: "Probability of an unnecessary SSTable lookup for a missing key.",
          symbols: [
            {
              symbol: "m/n",
              name: "Bits per key",
              meaning: "Memory allocated per stored key",
              shapeOrUnit: "bits",
              whyItMatters: "10 bits/key yields ~0.8% false positives",
            },
          ],
        },
        {
          id: "fc1",
          type: "flowchart",
          title: "Write Path Pipeline",
          page: 2,
          direction: "TB",
          nodes: [
            { id: "wal", label: "WAL Append", kind: "start", summary: "Durable sequential log" },
            { id: "mem", label: "MemTable Insert", kind: "process", summary: "Sorted skip list" },
            { id: "sst", label: "Flush SSTable", kind: "end", summary: "Immutable sorted file" },
          ],
          edges: [
            { from: "wal", to: "mem", label: "ack" },
            { from: "mem", to: "sst", label: "full" },
          ],
        },
        {
          id: "tx1",
          type: "taxonomy_tree",
          title: "Compaction Families",
          page: 3,
          root: {
            id: "root",
            label: "LSM Compaction",
            summary: "Merges overlapping sorted runs",
            children: [
              { id: "stcs", label: "Size-Tiered", summary: "Low write amp", pros: "Fast ingest", cons: "High space amp" },
              { id: "lcs", label: "Leveled", summary: "Bounded read amp", pros: "Tight space", cons: "Higher write amp" },
            ],
          },
        },
        {
          id: "tbl1",
          type: "table_explorer",
          title: "Workload Benchmark",
          caption: "Measured across 100M keys with <script>alert(1)</script> safety check.",
          page: 3,
          metricLabel: "Throughput",
          metricUnit: "kops/s",
          higherIsBetter: true,
          columns: ["Point Read", "Write"],
          rows: [
            { id: "r1", label: "B+Tree", values: ["180", "45"], numericScore: 180, note: "Best ordered scans" },
            { id: "r2", label: "LSM Leveled", values: ["140", "130"], numericScore: 140, note: "Balanced mixed load" },
          ],
        },
      ],
    },
  ],
};

describe("edition multi-format export", () => {
  it("generates safe slugs", () => {
    expect(safeExportSlug("Attention Is All You Need!")).toBe("attention-is-all-you-need");
    expect(safeExportSlug("   ")).toBe("paperalive-edition");
  });

  it("preserves exact copy across PPTX slide plan at selected depth with zero AI/model mentions", () => {
    const slides = buildPptxSlidePlan(SAMPLE_EDITION, "standard");
    const joined = JSON.stringify(slides);

    expect(joined).toContain("Standard paragraph one explaining in-place B+Tree updates.");
    expect(joined).toContain("Standard paragraph two covering immutable SSTable flushes verbatim.");
    expect(joined).toContain("Every disk seek has a cost you can measure directly.");
    expect(joined).toContain("Bloom Filter False Positive Rate");
    expect(joined).toContain("WAL Append");
    expect(joined).toContain("Size-Tiered");
    expect(joined).toContain("Best ordered scans");
    expect(joined).toContain("Write Amplification");
    expect(joined).not.toContain("Intuition paragraph alpha.");
    expect(joined).not.toMatch(/gemini|nvidia|nemotron|openrouter|groq|synthesized via/i);
  });

  it("splits long prose across multiple slides without dropping a single word", () => {
    const longEdition: InteractiveEdition = {
      ...SAMPLE_EDITION,
      sections: [
        {
          ...SAMPLE_EDITION.sections[0],
          blocks: [
            {
              id: "long",
              type: "prose",
              heading: "Exhaustive Analysis",
              page: 1,
              depth: {
                intuition: "Short.",
                standard: Array.from({ length: 6 }, (_, i) => `Paragraph ${i + 1}: ${"word ".repeat(65)}end-${i + 1}.`).join("\n\n"),
                deep: "Deep.",
              },
            },
          ],
        },
      ],
    };
    const proseSlides = buildPptxSlidePlan(longEdition, "standard").filter((s) => s.kind === "prose");
    expect(proseSlides.length).toBeGreaterThan(1);
    const fullText = proseSlides.flatMap((s) => s.paragraphs ?? []).join(" ");
    for (let i = 1; i <= 6; i++) {
      expect(fullText).toContain(`end-${i}.`);
    }
  });

  it("builds Markdown and XSS-escaped standalone HTML with exact copy", () => {
    const md = buildEditionMarkdown(SAMPLE_EDITION, "standard");
    expect(md).toContain("Standard paragraph two covering immutable SSTable flushes verbatim.");
    expect(md).toContain("| B+Tree | 180 | 45 | Best ordered scans |");
    expect(md).toContain("$$p \\approx e^{-(m/n)(\\ln 2)^2}$$");

    const html = buildEditionHtml(SAMPLE_EDITION, "standard");
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toMatch(/gemini|nvidia|nemotron|openrouter|groq/i);
  });

  it("strips internal fields in JSON export", () => {
    const polluted = {
      ...SAMPLE_EDITION,
      pdfHash: "abc123",
      sectionMeta: { "sec-1": { provider: "gemini", model: "gemini-3.5-flash-lite" } },
    } as InteractiveEdition;
    const raw = buildEditionJson(polluted);
    expect(raw).not.toContain("pdfHash");
    expect(raw).not.toContain("sectionMeta");
    expect(raw).not.toContain("gemini");
    expect(JSON.parse(raw).meta.title).toBe("Multi-Model Storage Engines");
  });
});
