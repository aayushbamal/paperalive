import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  callGeminiWithPdf,
  hashPdfBytes,
  MissingGeminiKeyError,
} from "@/lib/ai/gemini-pdf";
import {
  handleEditionOutline,
  handleEditionSection,
} from "@/lib/api/edition";
import {
  EditionOutlineSchema,
  InteractiveEditionSchema,
  SectionGenerationResponseSchema,
  type EditionOutline,
} from "@/lib/schemas/edition";
import { createRateLimiter } from "@/lib/security/rate-limit";

const VALID_PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj<<>>endobj\n");
const VALID_PDF_HASH = hashPdfBytes(VALID_PDF_BYTES);

const VALID_OUTLINE: EditionOutline = {
  schemaVersion: "2.0",
  meta: {
    title: "Attention Is All You Need",
    subtitle: "Replacing recurrence with multi-head self-attention for sequence transduction.",
    authors: "Vaswani et al.",
    venueOrYear: "NeurIPS 2017",
    domain: "cs_ml",
    domainLabel: "CS / ML",
    pageCount: 15,
    abstractHook: "Transformers process every token in parallel using attention weights instead of sequential recurrence.",
    keyContribution: "Achieves state-of-the-art translation quality with drastically lower training time.",
  },
  glossary: [
    {
      term: "Self-Attention",
      shortDef: "Each token computes weighted relevance over all tokens in the same sequence.",
      page: 3,
    },
  ],
  sections: [
    {
      id: "sec-intro",
      number: "0",
      title: "Why Ditch Recurrence?",
      kicker: "Intuition",
      pageStart: 1,
      pageEnd: 2,
      summary: "Parallel token mixing unlocks far faster training and shorter dependency paths.",
      readMinutes: 2,
    },
    {
      id: "sec-attention",
      number: "1",
      title: "Scaled Dot-Product Attention",
      kicker: "Core Equation",
      pageStart: 3,
      pageEnd: 5,
      summary: "How Q, K, V matrices and 1/sqrt(d_k) scaling keep softmax gradients healthy.",
      readMinutes: 4,
    },
  ],
};

const VALID_SECTION_RESPONSE = {
  sectionId: "sec-attention",
  blocks: [
    {
      id: "b-prose",
      type: "prose" as const,
      heading: "Balancing Dot Products",
      dropCap: true,
      page: 4,
      depth: {
        intuition: "Bigger query-key vectors create sharper dot products that saturate softmax.",
        standard: "Scaling by 1 / sqrt(d_k) keeps variance close to 1 before softmax.",
        deep: "Assuming unit-variance independent entries, q·k has variance d_k; dividing by sqrt(d_k) restores Var = 1.",
      },
    },
    {
      id: "b-scrub",
      type: "scrubbable_prose" as const,
      title: "Attention Cost Estimator",
      page: 4,
      lead: "Slide sequence length and head dimension to see how dot-product variance scales.",
      variables: [
        {
          id: "d_k",
          label: "Key dim",
          min: 8,
          max: 256,
          step: 8,
          defaultValue: 64,
        },
        {
          id: "seq",
          label: "Tokens",
          min: 16,
          max: 1024,
          step: 16,
          defaultValue: 128,
        },
      ],
      outputs: [
        {
          id: "scale",
          label: "Scale factor",
          expr: "1 / sqrt(d_k)",
          format: "fixed2" as const,
          highlight: true,
        },
        {
          id: "pairs",
          label: "Attention pairs",
          expr: "seq * seq",
          format: "int" as const,
        },
      ],
      insightTemplate: "At d_k = {{d_k}}, dividing by sqrt(d_k) scales logits by {{scale}}.",
    },
  ],
};

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "paperalive-edition-test-"));
  tempDirs.push(dir);
  return dir;
}

function makePdfFormData(
  bytes: Uint8Array,
  extra: Record<string, string> = {},
  filename = "paper.pdf",
): FormData {
  const fd = new FormData();
  const payload = new Uint8Array(bytes.byteLength);
  payload.set(bytes);
  fd.append("file", new File([payload], filename, { type: "application/pdf" }));
  for (const [k, v] of Object.entries(extra)) {
    fd.append(k, v);
  }
  return fd;
}

function makeLimiter() {
  return createRateLimiter({ windowMs: 60_000, maxPerIp: 10, dailyCap: 40 });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("edition Zod schemas", () => {
  it("validates EditionOutlineSchema, SectionGenerationResponseSchema, and InteractiveEditionSchema", () => {
    expect(EditionOutlineSchema.safeParse(VALID_OUTLINE).success).toBe(true);
    expect(SectionGenerationResponseSchema.safeParse(VALID_SECTION_RESPONSE).success).toBe(true);

    const fullEdition = {
      schemaVersion: "2.0" as const,
      id: "attention-test",
      arxivId: "1706.03762",
      meta: VALID_OUTLINE.meta,
      glossary: VALID_OUTLINE.glossary,
      sections: [
        { ...VALID_OUTLINE.sections[0], blocks: [] },
        { ...VALID_OUTLINE.sections[1], blocks: VALID_SECTION_RESPONSE.blocks },
      ],
    };
    expect(InteractiveEditionSchema.safeParse(fullEdition).success).toBe(true);

    const badOutline = { ...VALID_OUTLINE, sections: [VALID_OUTLINE.sections[0]] };
    expect(EditionOutlineSchema.safeParse(badOutline).success).toBe(false);
  });
});

describe("gemini-pdf helper", () => {
  it("hashes PDF bytes with deterministic SHA-256 hex", () => {
    expect(VALID_PDF_HASH).toMatch(/^[a-f0-9]{64}$/);
    expect(hashPdfBytes(VALID_PDF_BYTES)).toBe(VALID_PDF_HASH);
  });

  it("throws MissingGeminiKeyError when GEMINI_API_KEY is unset", async () => {
    await expect(
      callGeminiWithPdf(VALID_PDF_BYTES, "Outline this paper", {
        env: {} as unknown as NodeJS.ProcessEnv,
      }),
    ).rejects.toBeInstanceOf(MissingGeminiKeyError);

    try {
      await callGeminiWithPdf(VALID_PDF_BYTES, "Outline", {
        env: {} as unknown as NodeJS.ProcessEnv,
      });
    } catch (err) {
      expect((err as MissingGeminiKeyError).code).toBe("GEMINI_KEY_REQUIRED");
    }
  });

  it("sends native PDF inlineData with JSON mime type and default model", async () => {
    const generateContent = vi.fn(async (req: unknown) => {
      void req;
      return { text: JSON.stringify(VALID_OUTLINE) };
    });
    const res = await callGeminiWithPdf(VALID_PDF_BYTES, "Build outline", {
      env: { GEMINI_API_KEY: "secret-test-key" } as unknown as NodeJS.ProcessEnv,
      geminiClientFactory: () => ({ models: { generateContent } }),
    });

    expect(res.provider).toBe("gemini");
    expect(res.model).toBe("gemini-3.5-flash-lite");
    expect(generateContent).toHaveBeenCalledTimes(1);
    const callArg = generateContent.mock.calls[0]?.[0] as {
      model: string;
      contents: Array<{
        role: string;
        parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }>;
      }>;
      config: { responseMimeType: string; abortSignal: AbortSignal };
    };
    expect(callArg.model).toBe("gemini-3.5-flash-lite");
    expect(callArg.config.responseMimeType).toBe("application/json");
    expect(callArg.config.abortSignal).toBeInstanceOf(AbortSignal);
    expect(callArg.contents[0].parts[0].inlineData).toEqual({
      mimeType: "application/pdf",
      data: Buffer.from(VALID_PDF_BYTES).toString("base64"),
    });
    expect(callArg.contents[0].parts[1].text).toBe("Build outline");
  });
});

describe("POST /api/edition/outline", () => {
  it("returns 503 GEMINI_KEY_REQUIRED when GEMINI_API_KEY is missing", async () => {
    const req = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      body: makePdfFormData(VALID_PDF_BYTES),
    });
    const res = await handleEditionOutline(req, {
      env: {} as unknown as NodeJS.ProcessEnv,
      cacheRoot: makeTempDir(),
      rateLimiter: makeLimiter(),
    });
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.code).toBe("GEMINI_KEY_REQUIRED");
  });

  it("rejects files with invalid PDF magic bytes with 400", async () => {
    const notPdf = new TextEncoder().encode("<html>not a pdf</html>");
    const req = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      body: makePdfFormData(notPdf, {}, "fake.pdf"),
    });
    const res = await handleEditionOutline(req, {
      env: { GEMINI_API_KEY: "test-key" } as unknown as NodeJS.ProcessEnv,
      cacheRoot: makeTempDir(),
      rateLimiter: makeLimiter(),
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("INVALID_PDF");
  });

  it("repairs an invalid outline once, caches it, and bypasses Gemini on cache hit", async () => {
    const cacheRoot = makeTempDir();
    const geminiPdfCaller = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({ ...VALID_OUTLINE, sections: [] }),
        provider: "gemini" as const,
      })
      .mockResolvedValueOnce({
        text: "```json\n" + JSON.stringify(VALID_OUTLINE) + "\n```",
        provider: "gemini" as const,
      });

    const firstReq = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      body: makePdfFormData(VALID_PDF_BYTES, { title: "Attention" }),
    });
    const firstRes = await handleEditionOutline(firstReq, {
      env: { GEMINI_API_KEY: "test-key" } as unknown as NodeJS.ProcessEnv,
      cacheRoot,
      rateLimiter: makeLimiter(),
      geminiPdfCaller,
    });
    expect(firstRes.status).toBe(200);
    const firstJson = await firstRes.json();
    expect(firstJson.cacheHit).toBe(false);
    expect(firstJson.provider).toBe("gemini");
    expect(firstJson.pdfHash).toBe(VALID_PDF_HASH);
    expect(firstJson.outline.meta.title).toBe("Attention Is All You Need");
    expect(geminiPdfCaller).toHaveBeenCalledTimes(2);

    // Second request must hit cache and NOT invoke Gemini
    const secondReq = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      body: makePdfFormData(VALID_PDF_BYTES),
    });
    const secondRes = await handleEditionOutline(secondReq, {
      env: {} as unknown as NodeJS.ProcessEnv,
      cacheRoot,
      rateLimiter: makeLimiter(),
      geminiPdfCaller,
    });
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson.cacheHit).toBe(true);
    expect(secondJson.provider).toBe("cache");
    expect(geminiPdfCaller).toHaveBeenCalledTimes(2);
  });

  it("supports JSON arxivId input by fetching via handleFetchArxiv", async () => {
    const fetchMock = vi.fn(async () => new Response(VALID_PDF_BYTES, { status: 200 })) as unknown as typeof fetch;
    const geminiPdfCaller = vi.fn(async () => ({
      text: JSON.stringify(VALID_OUTLINE),
      provider: "gemini" as const,
    }));

    const req = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ arxivId: "1706.03762", title: "Attention" }),
    });
    const res = await handleEditionOutline(req, {
      env: { GEMINI_API_KEY: "test-key" } as unknown as NodeJS.ProcessEnv,
      cacheRoot: makeTempDir(),
      rateLimiter: makeLimiter(),
      fetchImpl: fetchMock,
      geminiPdfCaller,
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.outline.arxivId).toBe("1706.03762");
    expect(json.pdfHash).toBe(VALID_PDF_HASH);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(geminiPdfCaller).toHaveBeenCalledTimes(1);
  });

  it("enforces demo PIN and rate limit", async () => {
    const pinReq = new Request("http://localhost/api/edition/outline", {
      method: "POST",
      body: makePdfFormData(VALID_PDF_BYTES),
    });
    const pinRes = await handleEditionOutline(pinReq, {
      env: { PUBLIC_DEMO_MODE: "true", DEMO_ACCESS_PIN: "4321" } as unknown as NodeJS.ProcessEnv,
      cacheRoot: makeTempDir(),
    });
    expect(pinRes.status).toBe(401);

    const limiter = createRateLimiter({ windowMs: 60_000, maxPerIp: 1, dailyCap: 10 });
    const caller = vi.fn(async () => ({
      text: JSON.stringify(VALID_OUTLINE),
      provider: "gemini" as const,
    }));
    const otherPdf = new TextEncoder().encode("%PDF-1.7\nanother doc\n");

    const okRes = await handleEditionOutline(
      new Request("http://localhost/api/edition/outline", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.2" },
        body: makePdfFormData(VALID_PDF_BYTES),
      }),
      { cacheRoot: makeTempDir(), rateLimiter: limiter, geminiPdfCaller: caller },
    );
    expect(okRes.status).toBe(200);

    const rlRes = await handleEditionOutline(
      new Request("http://localhost/api/edition/outline", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.2" },
        body: makePdfFormData(otherPdf),
      }),
      { cacheRoot: makeTempDir(), rateLimiter: limiter, geminiPdfCaller: caller },
    );
    expect(rlRes.status).toBe(429);
    expect(rlRes.headers.get("retry-after")).toBeTruthy();
  });
});

describe("POST /api/edition/section", () => {
  it("rejects unsafe scrubbable_prose expressions like import(\"fs\") and does not cache them", async () => {
    const cacheRoot = makeTempDir();
    const unsafeSection = {
      ...VALID_SECTION_RESPONSE,
      blocks: [
        VALID_SECTION_RESPONSE.blocks[0],
        {
          ...VALID_SECTION_RESPONSE.blocks[1],
          outputs: [
            {
              id: "bad",
              label: "Exploit",
              expr: 'import("fs")',
            },
          ],
        },
      ],
    };

    const geminiPdfCaller = vi.fn(async () => ({
      text: JSON.stringify(unsafeSection),
      provider: "gemini" as const,
    }));

    const req = new Request("http://localhost/api/edition/section", {
      method: "POST",
      body: makePdfFormData(VALID_PDF_BYTES, {
        outline: JSON.stringify(VALID_OUTLINE),
        sectionId: "sec-attention",
      }),
    });
    const res = await handleEditionSection(req, {
      env: { GEMINI_API_KEY: "test-key" } as unknown as NodeJS.ProcessEnv,
      cacheRoot,
      rateLimiter: makeLimiter(),
      geminiPdfCaller,
    });
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.code).toBe("INVALID_SECTION");
    expect(json.details).toContain("scrubbable_prose");
    expect(geminiPdfCaller).toHaveBeenCalledTimes(1);

    const specsDir = path.join(cacheRoot, "specs");
    expect(fs.existsSync(specsDir)).toBe(false);
  });

  it("rejects unsafe embedded_sim curve_lab and optimization_surface formulas", async () => {
    const badCurve = {
      sectionId: "sec-attention",
      blocks: [
        {
          id: "sim-1",
          type: "embedded_sim",
          title: "Curve",
          prompt: "Explore curve",
          parameters: [
            {
              id: "k",
              label: "K",
              min: 1,
              max: 5,
              step: 0.5,
              defaultValue: 2,
              anchorIds: [],
              plainHelp: "Slope",
            },
          ],
          model: {
            kind: "curve_lab",
            xLabel: "x",
            yLabel: "y",
            xMin: 0,
            xMax: 10,
            yMin: 0,
            yMax: 10,
            series: [{ id: "s1", label: "Bad", expr: "evaluate('1+1')", color: "#0F766E" }],
          },
        },
      ],
    };

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      {
        cacheRoot: makeTempDir(),
        rateLimiter: makeLimiter(),
        geminiPdfCaller: async () => ({
          text: JSON.stringify(badCurve),
          provider: "gemini" as const,
        }),
      },
    );
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.details).toContain("curve_lab");

    const badSurface = {
      sectionId: "sec-attention",
      blocks: [
        {
          id: "sim-2",
          type: "embedded_sim",
          title: "Surface",
          prompt: "Explore surface",
          parameters: [
            {
              id: "lr",
              label: "LR",
              min: 0.01,
              max: 1,
              step: 0.01,
              defaultValue: 0.1,
              anchorIds: [],
              plainHelp: "Step size",
            },
          ],
          model: {
            kind: "optimization_surface",
            xLabel: "x",
            yLabel: "y",
            xMin: -2,
            xMax: 2,
            yMin: -2,
            yMax: 2,
            lossExpr: 'import("child_process")',
            startX: 1,
            startY: 1,
            optimumX: 0,
            optimumY: 0,
            steps: 20,
          },
        },
      ],
    };

    const res2 = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      {
        cacheRoot: makeTempDir(),
        rateLimiter: makeLimiter(),
        geminiPdfCaller: async () => ({
          text: JSON.stringify(badSurface),
          provider: "gemini" as const,
        }),
      },
    );
    expect(res2.status).toBe(502);
    const json2 = await res2.json();
    expect(json2.details).toContain("optimization_surface");
  });

  it("caches valid section output and serves subsequent JSON arxivId requests from cache", async () => {
    const cacheRoot = makeTempDir();
    const geminiPdfCaller = vi.fn(async () => ({
      text: JSON.stringify(VALID_SECTION_RESPONSE),
      provider: "gemini" as const,
    }));
    const fetchMock = vi.fn(async () => {
      throw new Error("Should not fetch PDF on cache hit");
    }) as unknown as typeof fetch;

    const firstRes = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      {
        env: { GEMINI_API_KEY: "test-key" } as unknown as NodeJS.ProcessEnv,
        cacheRoot,
        rateLimiter: makeLimiter(),
        geminiPdfCaller,
      },
    );
    expect(firstRes.status).toBe(200);
    const firstJson = await firstRes.json();
    expect(firstJson.sectionId).toBe("sec-attention");
    expect(firstJson.blocks).toHaveLength(2);
    expect(firstJson.cacheHit).toBe(false);
    expect(geminiPdfCaller).toHaveBeenCalledTimes(1);

    const cachedRes = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arxivId: "1706.03762",
          pdfHash: VALID_PDF_HASH,
          outline: VALID_OUTLINE,
          sectionId: "sec-attention",
        }),
      }),
      {
        env: {} as unknown as NodeJS.ProcessEnv,
        cacheRoot,
        rateLimiter: makeLimiter(),
        fetchImpl: fetchMock,
        geminiPdfCaller,
      },
    );
    expect(cachedRes.status).toBe(200);
    const cachedJson = await cachedRes.json();
    expect(cachedJson.cacheHit).toBe(true);
    expect(cachedJson.sectionId).toBe("sec-attention");
    expect(cachedJson.blocks).toHaveLength(2);
    expect(geminiPdfCaller).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("hashes malicious sectionId safely when caching", async () => {
    const cacheRoot = makeTempDir();
    const evilId = "../../etc/passwd";
    const evilOutline: EditionOutline = {
      ...VALID_OUTLINE,
      sections: [
        VALID_OUTLINE.sections[0],
        { ...VALID_OUTLINE.sections[1], id: evilId },
      ],
    };

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(evilOutline),
          sectionId: evilId,
        }),
      }),
      {
        cacheRoot,
        rateLimiter: makeLimiter(),
        geminiPdfCaller: async () => ({
          text: JSON.stringify({ ...VALID_SECTION_RESPONSE, sectionId: evilId }),
          provider: "gemini" as const,
        }),
      },
    );
    expect(res.status).toBe(200);
    const files = fs.readdirSync(path.join(cacheRoot, "specs"));
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[a-f0-9]{64}\.json$/);
  });

  it("retries once with repair prompt when generated section fails initial Zod validation", async () => {
    const cacheRoot = makeTempDir();
    const geminiPdfCaller = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          sectionId: "sec-attention",
          blocks: [{ id: "bad", type: "prose", depth: { intuition: "only one tier" } }],
        }),
        provider: "gemini" as const,
      })
      .mockResolvedValueOnce({
        text: JSON.stringify(VALID_SECTION_RESPONSE),
        provider: "gemini" as const,
      });

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      { cacheRoot, rateLimiter: makeLimiter(), geminiPdfCaller },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.blocks).toHaveLength(2);
    expect(geminiPdfCaller).toHaveBeenCalledTimes(2);
  });

  it("normalizes harmless LLM formatting drift (missing lane, overlong note/label, mismatched sectionId casing)", async () => {
    const cacheRoot = makeTempDir();
    const drifted = {
      sectionId: "SEC-ATTENTION",
      blocks: [
        {
          id: "t1",
          type: "table_explorer",
          title: "Database Index Survey Comparison Table With A Very Long Descriptive Title Exceeding Arbitrary Caps",
          caption: "Comparing relational and multi-model indexing methods across popular database systems.",
          metricLabel: "Coverage",
          columns: ["Model", "Index"],
          rows: Array.from({ length: 26 }, (_, i) => ({
            id: `r${i}`,
            label: `System ${i} ` + "detail ".repeat(18),
            values: ["Multi-model", "B-Tree", "ExtraColIgnored"],
            note: "N".repeat(540),
          })),
        },
        {
          id: "c1",
          type: "concept_diagram",
          title: "Pipeline",
          nodes: [
            { id: "n1", label: "Parse", role: "Stage", input: "SQL", transform: "AST", output: "Plan", ifRemoved: "No plan" },
            { id: "n2", label: "Select", role: "Stage", input: "Plan", transform: "Cost", output: "Idx", ifRemoved: "Slow scan" },
          ],
        },
      ],
    };

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      {
        cacheRoot,
        rateLimiter: makeLimiter(),
        geminiPdfCaller: async () => ({
          text: JSON.stringify(drifted),
          provider: "gemini" as const,
        }),
      },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.sectionId).toBe("sec-attention");
    expect(json.blocks[0].rows).toHaveLength(24);
    expect(json.blocks[0].rows[0].values).toHaveLength(2);
    expect(json.blocks[1].nodes[0].lane).toBe("primary");
  });

  it("supports flowchart, taxonomy_tree, and CSP-injects interactive_visual HTML", async () => {
    const cacheRoot = makeTempDir();
    const richPayload = {
      sectionId: "sec-attention",
      blocks: [
        {
          id: "fc-1",
          type: "flowchart",
          title: "Index Selection Flow",
          direction: "TB",
          nodes: [
            { id: "s", label: "Parse Workload", kind: "start", summary: "Extract queries" },
            { id: "d", label: "Multi-model?", kind: "decision", summary: "Check engine types" },
            { id: "e", label: "Select Indexes", kind: "end", summary: "Choose optimal subset" },
          ],
          edges: [
            { from: "s", to: "d", label: "AST" },
            { from: "d", to: "e", label: "Yes" },
          ],
        },
        {
          id: "tx-1",
          type: "taxonomy_tree",
          title: "Algorithm Taxonomy",
          root: {
            id: "root",
            label: "ISP Algorithms",
            summary: "Root family",
            children: [
              { id: "lp", label: "Linear Programming", summary: "Exact solver" },
              { id: "rl", label: "Reinforcement Learning", summary: "Learned advisor" },
            ],
          },
        },
        {
          id: "iv-1",
          type: "interactive_visual",
          title: "B-Tree Lookup Demo",
          caption: "Click a key to animate traversal.",
          height: 360,
          html: "<!DOCTYPE html><html><head><title>x</title></head><body><button>Go</button><script>console.log(1)</script></body></html>",
        },
      ],
    };

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        body: makePdfFormData(VALID_PDF_BYTES, {
          outline: JSON.stringify(VALID_OUTLINE),
          sectionId: "sec-attention",
        }),
      }),
      {
        cacheRoot,
        rateLimiter: makeLimiter(),
        geminiPdfCaller: async () => ({
          text: JSON.stringify(richPayload),
          provider: "gemini" as const,
        }),
      },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.blocks.map((b: { type: string }) => b.type)).toEqual([
      "flowchart",
      "taxonomy_tree",
      "interactive_visual",
    ]);
    expect(json.blocks[2].html).toContain("Content-Security-Policy");
    expect(json.blocks[2].html).toContain("connect-src 'none'");
  });

  it("routes local JSON sectionText requests through editionRouterCaller without uploading PDF bytes", async () => {
    const cacheRoot = makeTempDir();
    const routerCaller = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          sectionId: "sec-attention",
          blocks: [{ id: "bad", type: "prose", depth: { intuition: "incomplete" } }],
        }),
        provider: "nvidia" as const,
        model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
        laneId: "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
        latencyMs: 1200,
        attemptedLanes: ["nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b"],
      })
      .mockResolvedValueOnce({
        text: JSON.stringify(VALID_SECTION_RESPONSE),
        provider: "openrouter" as const,
        model: "nvidia/nemotron-3.5-super-vl:free",
        laneId: "openrouter:nvidia/nemotron-3.5-super-vl:free",
        latencyMs: 2100,
        attemptedLanes: ["openrouter:nvidia/nemotron-3.5-super-vl:free"],
      });

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfHash: VALID_PDF_HASH,
          outline: VALID_OUTLINE,
          sectionId: "sec-attention",
          workerSlot: 2,
          sectionText:
            "=== PAGE 4 ===\nScaled dot-product attention computes softmax((Q K^T) / sqrt(d_k)) V so dot products keep unit variance.",
        }),
      }),
      { cacheRoot, rateLimiter: makeLimiter(), editionRouterCaller: routerCaller },
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.provider).toBe("openrouter");
    expect(json.model).toBe("nvidia/nemotron-3.5-super-vl:free");
    expect(json.latencyMs).toBe(3300);
    expect(json.cacheHit).toBe(false);
    expect(routerCaller).toHaveBeenCalledTimes(2);
    expect(routerCaller.mock.calls[0]?.[1]).toMatchObject({ workerSlot: 2 });
    expect(routerCaller.mock.calls[1]?.[1]).toMatchObject({
      excludeLaneId: "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
    });

    // Cached repeat must return stored model metadata without calling any provider
    const cached = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfHash: VALID_PDF_HASH,
          outline: VALID_OUTLINE,
          sectionId: "sec-attention",
          sectionText: "A".repeat(120),
        }),
      }),
      { cacheRoot, rateLimiter: makeLimiter(), editionRouterCaller: routerCaller },
    );
    expect(cached.status).toBe(200);
    const cachedJson = await cached.json();
    expect(cachedJson.cacheHit).toBe(true);
    expect(cachedJson.model).toBe("nvidia/nemotron-3.5-super-vl:free");
    expect(routerCaller).toHaveBeenCalledTimes(2);
  });

  it("rejects unsafe mathjs expressions from editionRouterCaller immediately without repair retry", async () => {
    const cacheRoot = makeTempDir();
    const routerCaller = vi.fn(async () => ({
      text: JSON.stringify({
        ...VALID_SECTION_RESPONSE,
        blocks: [
          {
            ...VALID_SECTION_RESPONSE.blocks[1],
            outputs: [{ id: "bad", label: "Hack", expr: 'import("fs")' }],
          },
        ],
      }),
      provider: "nvidia" as const,
      model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
      laneId: "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
      latencyMs: 400,
      attemptedLanes: ["nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b"],
    }));

    const res = await handleEditionSection(
      new Request("http://localhost/api/edition/section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfHash: VALID_PDF_HASH,
          outline: VALID_OUTLINE,
          sectionId: "sec-attention",
          sectionText: "X".repeat(120),
        }),
      }),
      { cacheRoot, rateLimiter: makeLimiter(), editionRouterCaller: routerCaller },
    );

    expect(res.status).toBe(502);
    expect(routerCaller).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(path.join(cacheRoot, "specs"))).toBe(false);
  });
});
