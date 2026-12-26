import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildEditionOutlinePrompt,
  buildSectionBlocksPrompt,
} from "@/lib/ai/edition-prompts";
import {
  callEditionRouter,
  MissingEditionProviderError,
  type EditionRouterOptions,
  type EditionRouterResult,
} from "@/lib/ai/edition-router";
import {
  callGeminiWithPdf,
  hashPdfBytes,
  MissingGeminiKeyError,
  type GeminiPdfClientFactory,
} from "@/lib/ai/gemini-pdf";
import { extractJsonObject } from "@/lib/ai/providers";
import { injectSandboxCsp } from "@/lib/api/custom-sim";
import { handleFetchArxiv } from "@/lib/api/fetch-arxiv";
import {
  getDefaultCacheRoot,
  readCachedJsonDistributed,
  writeCachedJsonDistributed,
} from "@/lib/cache/server-cache";
import { validateExpression } from "@/lib/math/safe-eval";
import {
  EditionOutlineSchema,
  SectionGenerationResponseSchema,
  type EditionOutline,
  type InteractiveBlock,
} from "@/lib/schemas/edition";
import { validateArxivId } from "@/lib/security/arxiv";
import { createDistributedRateLimiter } from "@/lib/security/distributed-rate-limit";
import {
  checkDemoPin,
  createRateLimiter,
  getClientIp,
} from "@/lib/security/rate-limit";

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const defaultEditionLimiter = createDistributedRateLimiter({
  prefix: "edition",
  windowSec: 60,
  maxPerIp: 30,
  dailyCap: parsePositiveInt(process.env.DAILY_ANALYZE_CAP, 120),
});

const MIN_SECTION_TEXT_CHARS = 80;

export type GeminiPdfCaller = (
  pdfBytes: Uint8Array,
  prompt: string,
  opts?: { env?: NodeJS.ProcessEnv; timeoutMs?: number },
) => Promise<{ text: string; provider: "gemini" }>;

export type EditionRouterCaller = (
  prompt: string,
  opts?: EditionRouterOptions,
) => Promise<EditionRouterResult>;

export interface EditionDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiPdfClientFactory;
  geminiPdfCaller?: GeminiPdfCaller;
  editionRouterCaller?: EditionRouterCaller;
  cacheRoot?: string;
  rateLimiter?: ReturnType<typeof createRateLimiter>;
}

const OutlineJsonRequestSchema = z.object({
  arxivId: z.string().min(1).max(200),
  title: z.string().max(160).optional(),
});

const SectionJsonRequestSchema = z
  .object({
    arxivId: z.string().min(1).max(200).optional(),
    pdfHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    outline: EditionOutlineSchema,
    sectionId: z.string().min(1).max(64),
    sectionText: z.string().max(180_000).optional(),
    workerSlot: z.number().int().min(0).max(32).optional(),
  })
  .refine(
    (data) =>
      Boolean(data.arxivId) ||
      (Boolean(data.pdfHash) &&
        typeof data.sectionText === "string" &&
        data.sectionText.trim().length >= MIN_SECTION_TEXT_CHARS),
    { message: "Provide either arxivId or pdfHash with extracted sectionText." },
  );

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function getOutlineCacheKey(pdfHash: string): string {
  return sha256Hex(`outline:v3:${pdfHash}`);
}

function getSectionCacheKey(pdfHash: string, sectionId: string): string {
  return sha256Hex(`section:v3:${pdfHash}:${sectionId}`);
}

function hasPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (bytes[i] !== PDF_MAGIC[i]) return false;
  }
  return true;
}

function isFileLike(
  value: FormDataEntryValue | null,
): value is File {
  return (
    value !== null &&
    typeof value === "object" &&
    "arrayBuffer" in value &&
    typeof value.arrayBuffer === "function"
  );
}

async function readMultipartPdf(
  fileEntry: FormDataEntryValue | null,
): Promise<
  | { ok: true; bytes: Uint8Array; fileName?: string }
  | { ok: false; response: Response }
> {
  if (!isFileLike(fileEntry)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "A PDF file field named 'file' is required", code: "MISSING_PDF" },
        { status: 400 },
      ),
    };
  }

  if (typeof fileEntry.size === "number" && fileEntry.size > MAX_PDF_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PDF exceeds the 15 MB size limit", code: "PDF_TOO_LARGE" },
        { status: 413 },
      ),
    };
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Uploaded PDF is empty", code: "INVALID_PDF" },
        { status: 400 },
      ),
    };
  }
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PDF exceeds the 15 MB size limit", code: "PDF_TOO_LARGE" },
        { status: 413 },
      ),
    };
  }
  if (!hasPdfMagic(bytes)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Uploaded file is not a valid PDF", code: "INVALID_PDF" },
        { status: 400 },
      ),
    };
  }

  return {
    ok: true,
    bytes,
    fileName: typeof fileEntry.name === "string" ? fileEntry.name : undefined,
  };
}

async function fetchArxivPdfBytes(
  rawArxivId: string,
  fetchImpl?: typeof fetch,
): Promise<
  | { ok: true; bytes: Uint8Array; canonicalId: string }
  | { ok: false; response: Response }
> {
  const canonicalId = validateArxivId(rawArxivId);
  if (!canonicalId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid arXiv ID or URL", code: "INVALID_ARXIV_ID" },
        { status: 400 },
      ),
    };
  }

  const fetchReq = new Request(
    `http://localhost/api/fetch-arxiv?id=${encodeURIComponent(canonicalId)}`,
  );
  const res = await handleFetchArxiv(fetchReq, fetchImpl);
  if (!res.ok) {
    return { ok: false, response: res };
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PDF exceeds the 15 MB size limit", code: "PDF_TOO_LARGE" },
        { status: 413 },
      ),
    };
  }
  if (!hasPdfMagic(bytes)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Fetched file is not a valid PDF", code: "INVALID_PDF" },
        { status: 502 },
      ),
    };
  }

  return { ok: true, bytes, canonicalId };
}

function summarizeZodError(issues: z.ZodIssue[]): string {
  return issues
    .slice(0, 12)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

function validateOutlineText(
  rawText: string,
  canonicalArxivId?: string,
): { ok: true; outline: EditionOutline } | { ok: false; error: string } {
  const jsonText = extractJsonObject(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }

  const result = EditionOutlineSchema.safeParse(parsed);
  if (!result.success) {
    return { ok: false, error: summarizeZodError(result.error.issues) };
  }

  const outline =
    canonicalArxivId && !result.data.arxivId
      ? { ...result.data, arxivId: canonicalArxivId }
      : result.data;

  return { ok: true, outline };
}

function buildOutlineRepairPrompt(rawText: string, errorSummary: string): string {
  const safeRaw = rawText.length > 30_000 ? rawText.slice(0, 30_000) : rawText;
  const safeError =
    errorSummary.length > 4_000 ? errorSummary.slice(0, 4_000) : errorSummary;

  return `The following JSON failed validation against EditionOutline schemaVersion "2.0".

VALIDATION ERRORS:
${safeError}

PREVIOUS JSON:
${safeRaw}

TASK:
Fix every validation error while preserving factual accuracy from the attached PDF.
Return ONLY the corrected valid JSON object (no markdown fences, no commentary).`;
}

function validateBlockExpressions(blocks: InteractiveBlock[]): string[] {
  const issues: string[] = [];

  for (const block of blocks) {
    if (block.type === "scrubbable_prose") {
      const varIds = block.variables.map((v) => v.id);
      for (const output of block.outputs) {
        const check = validateExpression(output.expr, varIds);
        if (!check.ok) {
          issues.push(
            `scrubbable_prose "${block.id}" output "${output.id}" invalid expr: ${check.reason}`,
          );
        }
      }
    } else if (block.type === "embedded_sim") {
      const paramIds = block.parameters.map((p) => p.id);
      if (block.model.kind === "curve_lab") {
        for (const s of block.model.series) {
          const check = validateExpression(s.expr, ["x", ...paramIds]);
          if (!check.ok) {
            issues.push(
              `embedded_sim "${block.id}" curve_lab series "${s.id}" invalid expr: ${check.reason}`,
            );
          }
        }
      } else if (block.model.kind === "optimization_surface") {
        const check = validateExpression(block.model.lossExpr, [
          "x",
          "y",
          ...paramIds,
        ]);
        if (!check.ok) {
          issues.push(
            `embedded_sim "${block.id}" optimization_surface invalid lossExpr: ${check.reason}`,
          );
        }
      }
    }
  }

  return issues;
}

function clipStr(val: unknown, max: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function sanitizeTaxonomyNode(raw: unknown, depth = 0): unknown {
  if (!raw || typeof raw !== "object" || depth > 5) return null;
  const n = raw as Record<string, unknown>;
  const children = Array.isArray(n.children)
    ? n.children
        .slice(0, 10)
        .map((c) => sanitizeTaxonomyNode(c, depth + 1))
        .filter((c): c is NonNullable<typeof c> => c !== null)
    : undefined;
  return {
    id: clipStr(n.id, 48, `tax-${depth}-${Math.random().toString(36).slice(2, 6)}`),
    label: clipStr(n.label, 80, "Concept"),
    tag: n.tag ? clipStr(n.tag, 36) : undefined,
    summary: clipStr(n.summary, 360, "—"),
    details: n.details ? clipStr(n.details, 600) : undefined,
    examples: Array.isArray(n.examples)
      ? n.examples.slice(0, 8).map((e) => clipStr(String(e ?? ""), 80)).filter(Boolean)
      : undefined,
    pros: n.pros ? clipStr(n.pros, 240) : undefined,
    cons: n.cons ? clipStr(n.cons, 240) : undefined,
    children: children && children.length > 0 ? children : undefined,
  };
}

function sanitizeSectionPayload(
  raw: unknown,
  expectedSectionId: string,
  pageCount: number,
): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  const copy: Record<string, unknown> = { ...obj };

  if (
    typeof copy.sectionId === "string" &&
    copy.sectionId.trim().toLowerCase() === expectedSectionId.toLowerCase()
  ) {
    copy.sectionId = expectedSectionId;
  }

  if (!Array.isArray(copy.blocks)) return copy;

  copy.blocks = copy.blocks
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    .slice(0, 20)
    .map((item, bIdx) => {
    const b = { ...item };
    b.id = clipStr(b.id, 64, `block-${bIdx + 1}`);
    if (typeof b.page === "number" && Number.isFinite(b.page)) {
      b.page = Math.min(Math.max(1, Math.round(b.page)), pageCount);
    } else if ("page" in b) {
      delete b.page;
    }

    switch (b.type) {
      case "prose": {
        if ("heading" in b) b.heading = clipStr(b.heading, 160) || undefined;
        if ("quote" in b) b.quote = clipStr(b.quote, 360) || undefined;
        if ("sidenote" in b) b.sidenote = clipStr(b.sidenote, 480) || undefined;
        if (b.depth && typeof b.depth === "object") {
          const d = b.depth as Record<string, unknown>;
          b.depth = {
            intuition: clipStr(d.intuition, 4000),
            standard: clipStr(d.standard, 5000),
            deep: clipStr(d.deep, 6000),
          };
        }
        break;
      }
      case "symbol_equation": {
        b.label = clipStr(b.label, 140, "Equation");
        b.latex = clipStr(b.latex, 900);
        b.summary = clipStr(b.summary, 480);
        if (Array.isArray(b.symbols)) {
          b.symbols = b.symbols.slice(0, 12).map((sym) => {
            if (!sym || typeof sym !== "object") return sym;
            const s = sym as Record<string, unknown>;
            return {
              ...s,
              symbol: clipStr(s.symbol, 64),
              latex: s.latex ? clipStr(s.latex, 100) : undefined,
              name: clipStr(s.name, 80),
              meaning: clipStr(s.meaning, 360),
              shapeOrUnit: s.shapeOrUnit ? clipStr(s.shapeOrUnit, 80) : undefined,
              whyItMatters: s.whyItMatters ? clipStr(s.whyItMatters, 320) : undefined,
            };
          });
        }
        break;
      }
      case "scrubbable_prose": {
        b.title = clipStr(b.title, 160);
        b.lead = clipStr(b.lead, 360);
        b.insightTemplate = clipStr(b.insightTemplate, 480);
        if (Array.isArray(b.variables)) {
          b.variables = b.variables.slice(0, 5).map((v) => {
            if (!v || typeof v !== "object") return v;
            const vr = v as Record<string, unknown>;
            return {
              ...vr,
              label: clipStr(vr.label, 56),
              unit: vr.unit ? clipStr(vr.unit, 20) : undefined,
            };
          });
        }
        if (Array.isArray(b.outputs)) {
          b.outputs = b.outputs.slice(0, 6).map((o) => {
            if (!o || typeof o !== "object") return o;
            const out = o as Record<string, unknown>;
            return {
              ...out,
              label: clipStr(out.label, 80),
              unit: out.unit ? clipStr(out.unit, 20) : undefined,
            };
          });
        }
        break;
      }
      case "step_walkthrough": {
        b.title = clipStr(b.title, 160);
        if ("subtitle" in b) b.subtitle = clipStr(b.subtitle, 300) || undefined;
        if (Array.isArray(b.steps)) {
          b.steps = b.steps.slice(0, 12).map((st, idx) => {
            if (!st || typeof st !== "object") return st;
            const s = st as Record<string, unknown>;
            return {
              ...s,
              id: clipStr(s.id, 48, `step-${idx + 1}`),
              tag: clipStr(s.tag, 40, `Step ${idx + 1}`),
              title: clipStr(s.title, 120),
              explanation: clipStr(s.explanation, 900),
              latex: s.latex ? clipStr(s.latex, 420) : undefined,
              exampleIO: s.exampleIO ? clipStr(s.exampleIO, 320) : undefined,
              whyNeeded: clipStr(s.whyNeeded, 420),
            };
          });
        }
        break;
      }
      case "concept_diagram": {
        b.title = clipStr(b.title, 160);
        if ("subtitle" in b) b.subtitle = clipStr(b.subtitle, 300) || undefined;
        if (Array.isArray(b.nodes)) {
          b.nodes = b.nodes.slice(0, 12).map((nd, idx) => {
            if (!nd || typeof nd !== "object") return nd;
            const n = nd as Record<string, unknown>;
            return {
              ...n,
              id: clipStr(n.id, 48, `node-${idx + 1}`),
              label: clipStr(n.label, 64),
              role: clipStr(n.role, 48, "Stage"),
              input: clipStr(n.input, 180, "—"),
              transform: clipStr(n.transform, 360, "—"),
              output: clipStr(n.output, 180, "—"),
              ifRemoved: clipStr(n.ifRemoved, 320, "Degrades pipeline behavior."),
              lane: n.lane === "compare" ? "compare" : "primary",
            };
          });
        }
        break;
      }
      case "flowchart": {
        b.title = clipStr(b.title, 160, "Flowchart");
        if ("subtitle" in b) b.subtitle = clipStr(b.subtitle, 300) || undefined;
        b.direction = b.direction === "LR" ? "LR" : "TB";
        const validKinds = new Set(["start", "process", "decision", "data", "end"]);
        if (Array.isArray(b.nodes)) {
          b.nodes = b.nodes.slice(0, 14).map((nd, idx) => {
            if (!nd || typeof nd !== "object") return nd;
            const n = nd as Record<string, unknown>;
            return {
              ...n,
              id: clipStr(n.id, 48, `n-${idx + 1}`),
              label: clipStr(n.label, 80, `Step ${idx + 1}`),
              kind:
                typeof n.kind === "string" && validKinds.has(n.kind)
                  ? n.kind
                  : "process",
              layer:
                typeof n.layer === "number" && Number.isFinite(n.layer)
                  ? Math.min(8, Math.max(0, Math.round(n.layer)))
                  : undefined,
              summary: clipStr(n.summary, 360, "—"),
              details: n.details ? clipStr(n.details, 700) : undefined,
              example: n.example ? clipStr(n.example, 260) : undefined,
              caveat: n.caveat ? clipStr(n.caveat, 260) : undefined,
            };
          });
        }
        if (Array.isArray(b.edges)) {
          b.edges = b.edges.slice(0, 24).map((ed) => {
            if (!ed || typeof ed !== "object") return ed;
            const e = ed as Record<string, unknown>;
            return {
              from: clipStr(e.from, 48),
              to: clipStr(e.to, 48),
              label: e.label ? clipStr(e.label, 48) : undefined,
              dashed: Boolean(e.dashed),
            };
          });
        }
        break;
      }
      case "taxonomy_tree": {
        b.title = clipStr(b.title, 160, "Taxonomy");
        if ("subtitle" in b) b.subtitle = clipStr(b.subtitle, 300) || undefined;
        b.root = sanitizeTaxonomyNode(b.root, 0);
        break;
      }
      case "interactive_visual": {
        b.title = clipStr(b.title, 160, "Interactive Diagram");
        b.caption = clipStr(b.caption, 360, "Explore the concept interactively.");
        if ("interactionHint" in b) {
          b.interactionHint = clipStr(b.interactionHint, 200) || undefined;
        }
        b.height =
          typeof b.height === "number" && Number.isFinite(b.height)
            ? Math.min(640, Math.max(220, Math.round(b.height)))
            : 380;
        if (typeof b.html === "string" && b.html.trim().length > 0) {
          b.html = injectSandboxCsp(b.html);
        }
        break;
      }
      case "table_explorer": {
        b.title = clipStr(b.title, 160);
        b.caption = clipStr(b.caption, 360);
        b.metricLabel = clipStr(b.metricLabel, 80, "Score");
        if ("metricUnit" in b) b.metricUnit = clipStr(b.metricUnit, 32) || undefined;
        if (typeof b.higherIsBetter !== "boolean") b.higherIsBetter = true;
        const cols = Array.isArray(b.columns)
          ? b.columns.slice(0, 8).map((c) => clipStr(c, 48, "Col"))
          : [];
        b.columns = cols;
        if (Array.isArray(b.rows)) {
          b.rows = b.rows.slice(0, 24).map((row, rIdx) => {
            if (!row || typeof row !== "object") return row;
            const r = row as Record<string, unknown>;
            const rawVals = Array.isArray(r.values)
              ? r.values.map((v) => clipStr(String(v ?? "—"), 80, "—"))
              : [];
            const vals =
              cols.length > 0
                ? cols.map((_, cIdx) => rawVals[cIdx] ?? "—")
                : rawVals.slice(0, 8);
            return {
              ...r,
              id: clipStr(r.id, 48, `row-${rIdx + 1}`),
              label: clipStr(r.label, 100),
              values: vals,
              numericScore:
                typeof r.numericScore === "number" && Number.isFinite(r.numericScore)
                  ? r.numericScore
                  : undefined,
              note: clipStr(r.note, 480),
              tag: r.tag ? clipStr(r.tag, 36) : undefined,
            };
          });
        }
        break;
      }
      case "predict_check": {
        b.prompt = clipStr(b.prompt, 360);
        if (Array.isArray(b.options)) {
          b.options = b.options.slice(0, 4).map((opt, oIdx) => {
            if (!opt || typeof opt !== "object") return opt;
            const o = opt as Record<string, unknown>;
            return {
              ...o,
              id: clipStr(o.id, 24, `opt-${oIdx + 1}`),
              label: clipStr(o.label, 220),
              feedback: clipStr(o.feedback, 420),
            };
          });
        }
        break;
      }
    }

    return b;
  });

  return copy;
}

function buildSectionRepairPrompt(
  rawText: string,
  errorSummary: string,
  expectedSectionId: string,
  hasTextExcerpt = false,
): string {
  const safeRaw = rawText.length > 30_000 ? rawText.slice(0, 30_000) : rawText;
  const safeError =
    errorSummary.length > 4_000 ? errorSummary.slice(0, 4_000) : errorSummary;
  const sourceRef = hasTextExcerpt ? "the original paper excerpt" : "the attached PDF";

  return `The following JSON failed validation for section "${expectedSectionId}".

VALIDATION ERRORS:
${safeError}

PREVIOUS JSON:
${safeRaw}

TASK:
Fix every validation error while preserving factual accuracy from ${sourceRef}. Keep "sectionId" strictly equal to "${expectedSectionId}". If an embedded_sim or scrubbable_prose expression failed validation, replace it with a safe scalar mathjs expression (or drop only that block if a better prose/table/walkthrough block fits better).
Return ONLY the corrected valid JSON object (no markdown fences, no commentary).`;
}

function validateSectionPayload(
  raw: unknown,
  expectedSectionId: string,
  pageCount: number,
):
  | { ok: true; sectionId: string; blocks: InteractiveBlock[] }
  | { ok: false; kind: "schema" | "unsafe_expr"; error: string } {
  const sanitized = sanitizeSectionPayload(raw, expectedSectionId, pageCount);

  const parsed = SectionGenerationResponseSchema.safeParse(sanitized);
  if (!parsed.success) {
    return {
      ok: false,
      kind: "schema",
      error: summarizeZodError(parsed.error.issues),
    };
  }

  if (parsed.data.sectionId !== expectedSectionId) {
    return {
      ok: false,
      kind: "schema",
      error: `sectionId mismatch: expected "${expectedSectionId}", got "${parsed.data.sectionId}"`,
    };
  }

  const exprIssues = validateBlockExpressions(parsed.data.blocks);
  if (exprIssues.length > 0) {
    return { ok: false, kind: "unsafe_expr", error: exprIssues.join("; ") };
  }

  return {
    ok: true,
    sectionId: parsed.data.sectionId,
    blocks: parsed.data.blocks,
  };
}

function invokeGeminiPdf(
  pdfBytes: Uint8Array,
  prompt: string,
  env: NodeJS.ProcessEnv,
  deps: EditionDeps,
): Promise<{ text: string; provider: "gemini" }> {
  if (deps.geminiPdfCaller) {
    return deps.geminiPdfCaller(pdfBytes, prompt, { env });
  }
  return callGeminiWithPdf(pdfBytes, prompt, {
    env,
    geminiClientFactory: deps.geminiClientFactory,
  });
}

function mapGeminiError(err: unknown): Response {
  if (err instanceof MissingGeminiKeyError || err instanceof MissingEditionProviderError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { error: "AI edition service unavailable", code: "PROVIDER_ERROR" },
    { status: 502 },
  );
}

async function checkRateLimit(
  req: Request,
  limiter:
    | ReturnType<typeof createRateLimiter>
    | ReturnType<typeof createDistributedRateLimiter>,
): Promise<Response | null> {
  const rl = await limiter.check(getClientIp(req.headers));
  if (rl.allowed) return null;
  return NextResponse.json(
    {
      error:
        rl.reason === "DAILY_CAP_REACHED"
          ? "Daily analysis quota reached. Try again later."
          : "Too many analysis requests. Please slow down.",
      code: rl.reason,
      retryAfterSec: rl.retryAfterSec,
    },
    {
      status: 429,
      headers: { "Retry-After": String(rl.retryAfterSec) },
    },
  );
}

export async function handleEditionOutline(
  req: Request,
  deps: EditionDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const cacheRoot = deps.cacheRoot ?? getDefaultCacheRoot();
  const limiter = deps.rateLimiter ?? defaultEditionLimiter;

  if (!checkDemoPin(req.headers, env)) {
    return NextResponse.json(
      { error: "Valid demo access PIN required", code: "DEMO_PIN_REQUIRED" },
      { status: 401 },
    );
  }

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  let pdfBytes: Uint8Array;
  let titleHint: string | undefined;
  let canonicalArxivId: string | undefined;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Request must be valid multipart/form-data", code: "INVALID_FORM_DATA" },
        { status: 400 },
      );
    }

    const pdfResult = await readMultipartPdf(formData.get("file"));
    if (!pdfResult.ok) return pdfResult.response;
    pdfBytes = pdfResult.bytes;

    const rawTitle = formData.get("title");
    if (typeof rawTitle === "string" && rawTitle.trim()) {
      titleHint = rawTitle.trim().slice(0, 160);
    } else if (pdfResult.fileName) {
      titleHint = pdfResult.fileName.replace(/\.pdf$/i, "").slice(0, 160);
    }
  } else {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON or multipart/form-data", code: "INVALID_JSON" },
        { status: 400 },
      );
    }

    const parsedReq = OutlineJsonRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        {
          error: "Invalid outline request payload",
          code: "INVALID_REQUEST",
          issues: parsedReq.error.issues.slice(0, 8),
        },
        { status: 400 },
      );
    }

    const fetched = await fetchArxivPdfBytes(parsedReq.data.arxivId, deps.fetchImpl);
    if (!fetched.ok) return fetched.response;
    pdfBytes = fetched.bytes;
    canonicalArxivId = fetched.canonicalId;
    titleHint = parsedReq.data.title?.trim() || `arXiv ${fetched.canonicalId}`;
  }

  const pdfHash = hashPdfBytes(pdfBytes);
  const cacheKey = getOutlineCacheKey(pdfHash);

  const cached = await readCachedJsonDistributed<unknown>(cacheKey, cacheRoot, env);
  if (cached !== null) {
    const validCached = EditionOutlineSchema.safeParse(cached);
    if (validCached.success) {
      return NextResponse.json({
        outline: validCached.data,
        pdfHash,
        provider: "cache",
        cacheHit: true,
      });
    }
  }

  const limited = await checkRateLimit(req, limiter);
  if (limited) return limited;

  let rawText: string;
  let provider: "gemini";
  try {
    const first = await invokeGeminiPdf(
      pdfBytes,
      buildEditionOutlinePrompt(titleHint),
      env,
      deps,
    );
    rawText = first.text;
    provider = first.provider;
  } catch (err) {
    return mapGeminiError(err);
  }

  let validation = validateOutlineText(rawText, canonicalArxivId);
  if (!validation.ok) {
    try {
      const repair = await invokeGeminiPdf(
        pdfBytes,
        buildOutlineRepairPrompt(rawText, validation.error),
        env,
        deps,
      );
      provider = repair.provider;
      validation = validateOutlineText(repair.text, canonicalArxivId);
    } catch (err) {
      return mapGeminiError(err);
    }
  }

  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Generated outline failed validation after repair attempt",
        code: "INVALID_OUTLINE",
        details: validation.error,
      },
      { status: 502 },
    );
  }

  await writeCachedJsonDistributed(cacheKey, validation.outline, cacheRoot, env);

  return NextResponse.json({
    outline: validation.outline,
    pdfHash,
    provider,
    cacheHit: false,
  });
}

export async function handleEditionSection(
  req: Request,
  deps: EditionDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const cacheRoot = deps.cacheRoot ?? getDefaultCacheRoot();
  const limiter = deps.rateLimiter ?? defaultEditionLimiter;

  if (!checkDemoPin(req.headers, env)) {
    return NextResponse.json(
      { error: "Valid demo access PIN required", code: "DEMO_PIN_REQUIRED" },
      { status: 401 },
    );
  }

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  let outline: EditionOutline;
  let sectionId: string;
  let pdfHash: string | undefined;
  let pdfBytes: Uint8Array | undefined;
  let arxivIdToFetch: string | undefined;
  let sectionText: string | undefined;
  let workerSlot: number | undefined;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Request must be valid multipart/form-data", code: "INVALID_FORM_DATA" },
        { status: 400 },
      );
    }

    const pdfResult = await readMultipartPdf(formData.get("file"));
    if (!pdfResult.ok) return pdfResult.response;
    pdfBytes = pdfResult.bytes;
    pdfHash = hashPdfBytes(pdfBytes);

    const rawOutline = formData.get("outline");
    if (typeof rawOutline !== "string" || !rawOutline.trim()) {
      return NextResponse.json(
        { error: "An 'outline' JSON string field is required", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }
    let parsedOutlineJson: unknown;
    try {
      parsedOutlineJson = JSON.parse(rawOutline);
    } catch {
      return NextResponse.json(
        { error: "The 'outline' field must be valid JSON", code: "INVALID_JSON" },
        { status: 400 },
      );
    }
    const outlineResult = EditionOutlineSchema.safeParse(parsedOutlineJson);
    if (!outlineResult.success) {
      return NextResponse.json(
        {
          error: "Invalid outline payload",
          code: "INVALID_REQUEST",
          issues: outlineResult.error.issues.slice(0, 8),
        },
        { status: 400 },
      );
    }
    outline = outlineResult.data;

    const rawSectionId = formData.get("sectionId");
    if (typeof rawSectionId !== "string" || !rawSectionId.trim() || rawSectionId.length > 64) {
      return NextResponse.json(
        { error: "A valid 'sectionId' field is required", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }
    sectionId = rawSectionId.trim();

    const rawSectionText = formData.get("sectionText");
    if (typeof rawSectionText === "string" && rawSectionText.trim()) {
      sectionText = rawSectionText.slice(0, 180_000);
    }
    const rawSlot = formData.get("workerSlot");
    if (typeof rawSlot === "string" && /^\d+$/.test(rawSlot.trim())) {
      const slotNum = Number(rawSlot.trim());
      if (slotNum >= 0 && slotNum <= 32) workerSlot = slotNum;
    }
  } else {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON or multipart/form-data", code: "INVALID_JSON" },
        { status: 400 },
      );
    }

    const parsedReq = SectionJsonRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        {
          error: "Invalid section request payload",
          code: "INVALID_REQUEST",
          issues: parsedReq.error.issues.slice(0, 8),
        },
        { status: 400 },
      );
    }

    outline = parsedReq.data.outline;
    sectionId = parsedReq.data.sectionId;
    pdfHash = parsedReq.data.pdfHash;
    arxivIdToFetch = parsedReq.data.arxivId;
    sectionText = parsedReq.data.sectionText;
    workerSlot = parsedReq.data.workerSlot;
  }

  const section = outline.sections.find((s) => s.id === sectionId);
  if (!section) {
    return NextResponse.json(
      { error: "Section not found in outline", code: "INVALID_SECTION_ID" },
      { status: 400 },
    );
  }

  const readSectionCache = async (hash: string) => {
    const cached = await readCachedJsonDistributed<Record<string, unknown>>(
      getSectionCacheKey(hash, sectionId),
      cacheRoot,
      env,
    );
    if (cached === null) return null;
    const validCached = validateSectionPayload(
      cached,
      section.id,
      outline.meta.pageCount,
    );
    if (!validCached.ok) return null;
    return NextResponse.json({
      sectionId: validCached.sectionId,
      blocks: validCached.blocks,
      provider: typeof cached.provider === "string" ? cached.provider : "cache",
      model: typeof cached.model === "string" ? cached.model : undefined,
      latencyMs: typeof cached.latencyMs === "number" ? cached.latencyMs : undefined,
      cacheHit: true,
    });
  };

  if (pdfHash) {
    const hit = await readSectionCache(pdfHash);
    if (hit) return hit;
  }

  const hasUsableSectionText =
    typeof sectionText === "string" && sectionText.trim().length >= MIN_SECTION_TEXT_CHARS;

  if (!pdfBytes && (!hasUsableSectionText || deps.geminiPdfCaller)) {
    const fetched = await fetchArxivPdfBytes(arxivIdToFetch!, deps.fetchImpl);
    if (!fetched.ok) return fetched.response;
    pdfBytes = fetched.bytes;
    const actualHash = hashPdfBytes(pdfBytes);
    if (pdfHash && pdfHash !== actualHash) {
      return NextResponse.json(
        { error: "Provided pdfHash does not match fetched arXiv PDF", code: "PDF_HASH_MISMATCH" },
        { status: 400 },
      );
    }
    pdfHash = actualHash;

    // Re-check cache after hashing when the caller omitted pdfHash
    const hit = await readSectionCache(pdfHash);
    if (hit) return hit;
  }

  const limited = await checkRateLimit(req, limiter);
  if (limited) return limited;

  const useMultiProviderText = hasUsableSectionText && !deps.geminiPdfCaller;
  const invokeTextRouter = (
    prompt: string,
    extra?: { excludeLaneId?: string; preferProvider?: "gemini" },
  ) => {
    const caller = deps.editionRouterCaller ?? callEditionRouter;
    return caller(prompt, {
      env,
      fetchImpl: deps.fetchImpl,
      workerSlot,
      excludeLaneId: extra?.excludeLaneId,
      preferProvider: extra?.preferProvider,
    });
  };

  let rawText: string;
  let usedProvider: string;
  let usedModel: string | undefined;
  let usedLaneId: string | undefined;
  let usedLatencyMs: number | undefined;
  const callStart = Date.now();

  try {
    if (useMultiProviderText) {
      const result = await invokeTextRouter(
        buildSectionBlocksPrompt(outline, section, sectionText),
      );
      rawText = result.text;
      usedProvider = result.provider;
      usedModel = result.model;
      usedLaneId = result.laneId;
      usedLatencyMs = result.latencyMs;
    } else {
      const result = await invokeGeminiPdf(
        pdfBytes!,
        buildSectionBlocksPrompt(outline, section),
        env,
        deps,
      );
      rawText = result.text;
      usedProvider = result.provider;
      usedModel = env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
      usedLatencyMs = Date.now() - callStart;
    }
  } catch (err) {
    return mapGeminiError(err);
  }

  const parseAndValidate = (text: string) => {
    const jsonText = extractJsonObject(text);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonText);
    } catch (err) {
      return {
        ok: false as const,
        kind: "schema" as const,
        error: `Invalid JSON syntax: ${err instanceof Error ? err.message : "parse error"}`,
      };
    }
    return validateSectionPayload(parsedJson, section.id, outline.meta.pageCount);
  };

  let validation = parseAndValidate(rawText);
  // Fail closed immediately on unsafe expressions; retry once only on JSON/schema drift
  if (!validation.ok && validation.kind === "schema") {
    try {
      const repairPrompt = buildSectionRepairPrompt(
        rawText,
        validation.error,
        section.id,
        useMultiProviderText,
      );
      if (useMultiProviderText) {
        const repair = await invokeTextRouter(repairPrompt, {
          excludeLaneId: usedLaneId,
          preferProvider: "gemini",
        });
        usedProvider = repair.provider;
        usedModel = repair.model;
        usedLatencyMs = (usedLatencyMs ?? 0) + repair.latencyMs;
        validation = parseAndValidate(repair.text);
      } else {
        const repair = await invokeGeminiPdf(pdfBytes!, repairPrompt, env, deps);
        usedProvider = repair.provider;
        usedLatencyMs = Date.now() - callStart;
        validation = parseAndValidate(repair.text);
      }
    } catch (err) {
      return mapGeminiError(err);
    }
  }

  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Generated section failed validation",
        code: "INVALID_SECTION",
        details: validation.error,
      },
      { status: 502 },
    );
  }

  const payload = {
    sectionId: validation.sectionId,
    blocks: validation.blocks,
    provider: usedProvider,
    model: usedModel,
    latencyMs: usedLatencyMs,
  };
  await writeCachedJsonDistributed(
    getSectionCacheKey(pdfHash!, sectionId),
    payload,
    cacheRoot,
    env,
  );

  return NextResponse.json({
    ...payload,
    cacheHit: false,
  });
}
