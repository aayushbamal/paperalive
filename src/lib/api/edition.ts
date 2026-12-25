import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildEditionOutlinePrompt,
  buildSectionBlocksPrompt,
} from "@/lib/ai/edition-prompts";
import {
  callGeminiWithPdf,
  hashPdfBytes,
  MissingGeminiKeyError,
  type GeminiPdfClientFactory,
} from "@/lib/ai/gemini-pdf";
import { extractJsonObject } from "@/lib/ai/providers";
import { handleFetchArxiv } from "@/lib/api/fetch-arxiv";
import {
  getDefaultCacheRoot,
  readCachedJson,
  writeCachedJson,
} from "@/lib/cache/server-cache";
import { validateExpression } from "@/lib/math/safe-eval";
import {
  EditionOutlineSchema,
  SectionGenerationResponseSchema,
  type EditionOutline,
  type InteractiveBlock,
} from "@/lib/schemas/edition";
import { validateArxivId } from "@/lib/security/arxiv";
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

const defaultEditionLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerIp: 10,
  dailyCap: parsePositiveInt(process.env.DAILY_ANALYZE_CAP, 40),
});

export type GeminiPdfCaller = (
  pdfBytes: Uint8Array,
  prompt: string,
  opts?: { env?: NodeJS.ProcessEnv; timeoutMs?: number },
) => Promise<{ text: string; provider: "gemini" }>;

export interface EditionDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiPdfClientFactory;
  geminiPdfCaller?: GeminiPdfCaller;
  cacheRoot?: string;
  rateLimiter?: ReturnType<typeof createRateLimiter>;
}

const OutlineJsonRequestSchema = z.object({
  arxivId: z.string().min(1).max(200),
  title: z.string().max(160).optional(),
});

const SectionJsonRequestSchema = z.object({
  arxivId: z.string().min(1).max(200),
  pdfHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  outline: EditionOutlineSchema,
  sectionId: z.string().min(1).max(64),
});

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function getOutlineCacheKey(pdfHash: string): string {
  return sha256Hex(`outline:v2:${pdfHash}`);
}

function getSectionCacheKey(pdfHash: string, sectionId: string): string {
  return sha256Hex(`section:v2:${pdfHash}:${sectionId}`);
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

function validateSectionPayload(
  raw: unknown,
  expectedSectionId: string,
  pageCount: number,
):
  | { ok: true; sectionId: string; blocks: InteractiveBlock[] }
  | { ok: false; error: string } {
  if (
    raw &&
    typeof raw === "object" &&
    "blocks" in raw &&
    Array.isArray((raw as { blocks: unknown }).blocks)
  ) {
    for (const block of (raw as { blocks: unknown[] }).blocks) {
      if (block && typeof block === "object" && "page" in block) {
        const rawPage = (block as { page: unknown }).page;
        if (typeof rawPage === "number" && Number.isFinite(rawPage)) {
          (block as { page: number }).page = Math.min(
            Math.max(1, Math.round(rawPage)),
            pageCount,
          );
        }
      }
    }
  }

  const parsed = SectionGenerationResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: summarizeZodError(parsed.error.issues) };
  }

  if (parsed.data.sectionId !== expectedSectionId) {
    return {
      ok: false,
      error: `sectionId mismatch: expected "${expectedSectionId}", got "${parsed.data.sectionId}"`,
    };
  }

  const exprIssues = validateBlockExpressions(parsed.data.blocks);
  if (exprIssues.length > 0) {
    return { ok: false, error: exprIssues.join("; ") };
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
  if (err instanceof MissingGeminiKeyError) {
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

function checkRateLimit(
  req: Request,
  limiter: ReturnType<typeof createRateLimiter>,
): Response | null {
  const rl = limiter.check(getClientIp(req.headers));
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

  const cached = readCachedJson<unknown>(cacheKey, cacheRoot);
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

  const limited = checkRateLimit(req, limiter);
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

  writeCachedJson(cacheKey, validation.outline, cacheRoot);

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
  }

  const section = outline.sections.find((s) => s.id === sectionId);
  if (!section) {
    return NextResponse.json(
      { error: "Section not found in outline", code: "INVALID_SECTION_ID" },
      { status: 400 },
    );
  }

  if (pdfHash) {
    const cached = readCachedJson<unknown>(getSectionCacheKey(pdfHash, sectionId), cacheRoot);
    if (cached !== null) {
      const validCached = validateSectionPayload(
        cached,
        section.id,
        outline.meta.pageCount,
      );
      if (validCached.ok) {
        return NextResponse.json({
          sectionId: validCached.sectionId,
          blocks: validCached.blocks,
          cacheHit: true,
        });
      }
    }
  }

  if (!pdfBytes) {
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
    const cached = readCachedJson<unknown>(getSectionCacheKey(pdfHash, sectionId), cacheRoot);
    if (cached !== null) {
      const validCached = validateSectionPayload(
        cached,
        section.id,
        outline.meta.pageCount,
      );
      if (validCached.ok) {
        return NextResponse.json({
          sectionId: validCached.sectionId,
          blocks: validCached.blocks,
          cacheHit: true,
        });
      }
    }
  }

  const limited = checkRateLimit(req, limiter);
  if (limited) return limited;

  let rawText: string;
  try {
    const result = await invokeGeminiPdf(
      pdfBytes,
      buildSectionBlocksPrompt(outline, section),
      env,
      deps,
    );
    rawText = result.text;
  } catch (err) {
    return mapGeminiError(err);
  }

  const jsonText = extractJsonObject(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch (err) {
    return NextResponse.json(
      {
        error: "Generated section was not valid JSON",
        code: "INVALID_SECTION",
        details: err instanceof Error ? err.message : "parse error",
      },
      { status: 502 },
    );
  }

  const validation = validateSectionPayload(
    parsedJson,
    section.id,
    outline.meta.pageCount,
  );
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
  };
  writeCachedJson(getSectionCacheKey(pdfHash!, sectionId), payload, cacheRoot);

  return NextResponse.json({
    ...payload,
    cacheHit: false,
  });
}
