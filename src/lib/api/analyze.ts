import { NextResponse } from "next/server";
import { buildAnalyzePrompt, buildRepairPrompt } from "@/lib/ai/prompts";
import {
  callProviderChain,
  extractJsonObject,
  NoProviderError,
  type GeminiClientFactory,
  type ProviderName,
} from "@/lib/ai/providers";
import {
  getDefaultCacheRoot,
  readCachedJson,
  writeCachedJson,
} from "@/lib/cache/server-cache";
import { validateExpression } from "@/lib/math/safe-eval";
import {
  AnalyzeRequestSchema,
  SimulationSpecSchema,
  type SimulationSpec,
} from "@/lib/schemas/simulation";
import {
  checkDemoPin,
  createRateLimiter,
  getClientIp,
} from "@/lib/security/rate-limit";

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const defaultAnalyzeLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerIp: 10,
  dailyCap: parsePositiveInt(process.env.DAILY_ANALYZE_CAP, 40),
});

export interface AnalyzeDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiClientFactory;
  cacheRoot?: string;
  rateLimiter?: ReturnType<typeof createRateLimiter>;
}

function clampAndValidateSpec(
  rawText: string,
  pageCount: number,
):
  | { ok: true; spec: SimulationSpec }
  | { ok: false; error: string } {
  const jsonText = extractJsonObject(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }

  // Clamp anchor page bounds to [1, pageCount] before Zod validation if numeric
  if (
    parsedJson &&
    typeof parsedJson === "object" &&
    "anchors" in parsedJson &&
    Array.isArray((parsedJson as { anchors: unknown }).anchors)
  ) {
    for (const anchor of (parsedJson as { anchors: unknown[] }).anchors) {
      if (anchor && typeof anchor === "object" && "page" in anchor) {
        const rawPage = (anchor as { page: unknown }).page;
        if (typeof rawPage === "number" && Number.isFinite(rawPage)) {
          (anchor as { page: number }).page = Math.min(
            Math.max(1, Math.round(rawPage)),
            pageCount,
          );
        }
      }
    }
  }

  const zodResult = SimulationSpecSchema.safeParse(parsedJson);
  if (!zodResult.success) {
    const issueSummary = zodResult.error.issues
      .slice(0, 12)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    return { ok: false, error: issueSummary };
  }

  const spec = zodResult.data;
  const issues: string[] = [];

  if (spec.primitive !== spec.model.kind) {
    issues.push(
      `primitive (${spec.primitive}) must match model.kind (${spec.model.kind})`,
    );
  }

  const paramIds = spec.parameters.map((p) => p.id);

  if (spec.model.kind === "curve_lab") {
    for (const s of spec.model.series) {
      const check = validateExpression(s.expr, ["x", ...paramIds]);
      if (!check.ok) {
        issues.push(`curve_lab series "${s.id}" invalid expr: ${check.reason}`);
      }
    }
  } else if (spec.model.kind === "optimization_surface") {
    const check = validateExpression(spec.model.lossExpr, ["x", "y", ...paramIds]);
    if (!check.ok) {
      issues.push(`optimization_surface invalid lossExpr: ${check.reason}`);
    }
  }

  for (const rule of spec.narrationRules) {
    const check = validateExpression(rule.when, paramIds);
    if (!check.ok) {
      issues.push(`narrationRules "${rule.id}" invalid when expr: ${check.reason}`);
    }
  }

  if (issues.length > 0) {
    return { ok: false, error: issues.join("; ") };
  }

  return { ok: true, spec };
}

export async function handleAnalyze(
  req: Request,
  deps: AnalyzeDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const cacheRoot = deps.cacheRoot ?? getDefaultCacheRoot();
  const limiter = deps.rateLimiter ?? defaultAnalyzeLimiter;

  if (!checkDemoPin(req.headers, env)) {
    return NextResponse.json(
      { error: "Valid demo access PIN required", code: "DEMO_PIN_REQUIRED" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsedReq = AnalyzeRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      {
        error: "Invalid analyze request payload",
        code: "INVALID_REQUEST",
        issues: parsedReq.error.issues.slice(0, 8),
      },
      { status: 400 },
    );
  }

  const reqData = parsedReq.data;

  // Serve cached valid specs immediately without spending LLM quota
  const cached = readCachedJson<unknown>(reqData.pdfHash, cacheRoot);
  if (cached !== null) {
    const validCached = SimulationSpecSchema.safeParse(cached);
    if (validCached.success) {
      return NextResponse.json({
        spec: validCached.data,
        provider: "cache",
        cacheHit: true,
      });
    }
  }

  const rl = limiter.check(getClientIp(req.headers));
  if (!rl.allowed) {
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

  const callOpts = {
    env,
    fetchImpl: deps.fetchImpl,
    geminiClientFactory: deps.geminiClientFactory,
  };

  let rawText: string;
  let provider: ProviderName;

  try {
    const first = await callProviderChain(buildAnalyzePrompt(reqData), callOpts);
    rawText = first.text;
    provider = first.provider;
  } catch (err) {
    if (err instanceof NoProviderError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "AI analysis service unavailable", code: "PROVIDER_ERROR" },
      { status: 502 },
    );
  }

  let validation = clampAndValidateSpec(rawText, reqData.pageCount);

  if (!validation.ok) {
    try {
      const repair = await callProviderChain(
        buildRepairPrompt(rawText, validation.error),
        callOpts,
      );
      provider = repair.provider;
      validation = clampAndValidateSpec(repair.text, reqData.pageCount);
    } catch (err) {
      if (err instanceof NoProviderError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: 503 },
        );
      }
      return NextResponse.json(
        { error: "AI repair attempt failed", code: "PROVIDER_ERROR" },
        { status: 502 },
      );
    }
  }

  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Generated specification failed validation after repair attempt",
        code: "INVALID_SPEC",
        details: validation.error,
      },
      { status: 502 },
    );
  }

  writeCachedJson(reqData.pdfHash, validation.spec, cacheRoot);

  return NextResponse.json({
    spec: validation.spec,
    provider,
    cacheHit: false,
  });
}

