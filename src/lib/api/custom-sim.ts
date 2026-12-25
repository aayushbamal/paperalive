import { NextResponse } from "next/server";
import { buildCustomSimPrompt } from "@/lib/ai/prompts";
import {
  callProviderChain,
  extractJsonObject,
  NoProviderError,
  type GeminiClientFactory,
} from "@/lib/ai/providers";
import { CustomSimRequestSchema } from "@/lib/schemas/simulation";
import {
  checkDemoPin,
  createRateLimiter,
  getClientIp,
} from "@/lib/security/rate-limit";

const MAX_HTML_BYTES = 65_536; // 64 KB

const SANDBOX_CSP_CONTENT =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none';";

const SANDBOX_CSP_META = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP_CONTENT}">`;

const ERROR_RELAY_SCRIPT = `<script>(function(){function send(m){try{parent.postMessage({type:'sim_error',message:String(m||'Unknown simulation error').slice(0,240)},'*');}catch(_){}}window.addEventListener('error',function(e){send(e&&e.message?e.message:'Runtime error');});window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;send(r&&r.message?r.message:r);});})();</script>`;

export function injectSandboxCsp(html: string): string {
  // Strip any model-supplied CSP meta tags so our strict policy cannot be shadowed
  const stripped = html.replace(
    /<meta[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi,
    "",
  );
  const injection = `${SANDBOX_CSP_META}\n${ERROR_RELAY_SCRIPT}\n`;

  const headMatch = stripped.match(/<head(?:\s[^>]*)?>/i);
  if (headMatch && headMatch.index !== undefined) {
    const insertAt = headMatch.index + headMatch[0].length;
    return stripped.slice(0, insertAt) + "\n" + injection + stripped.slice(insertAt);
  }

  const doctypeMatch = stripped.match(/^\s*<!doctype\s+html[^>]*>/i);
  if (doctypeMatch) {
    const insertAt = doctypeMatch[0].length;
    return stripped.slice(0, insertAt) + "\n" + injection + stripped.slice(insertAt);
  }

  return injection + stripped;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const defaultCustomSimLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerIp: 5,
  dailyCap: parsePositiveInt(process.env.DAILY_CUSTOM_SIM_CAP, 20),
});

export interface CustomSimDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiClientFactory;
  rateLimiter?: ReturnType<typeof createRateLimiter>;
}

function extractHtmlFromProviderOutput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle standard JSON response { "html": "..." }
  try {
    const parsed = JSON.parse(extractJsonObject(trimmed)) as { html?: unknown };
    if (typeof parsed.html === "string" && parsed.html.trim().length > 0) {
      return parsed.html;
    }
  } catch {
    // Fall back if provider returned raw HTML directly
    const unwrapped = trimmed.replace(/^```(?:html)?\s*([\s\S]*?)\s*```$/i, "$1").trim();
    if (/^<!doctype\s+html|^<html|^<div|^<svg|^<canvas/i.test(unwrapped)) {
      return unwrapped;
    }
  }

  return null;
}

export async function handleCustomSim(
  req: Request,
  deps: CustomSimDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const limiter = deps.rateLimiter ?? defaultCustomSimLimiter;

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

  const parsed = CustomSimRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid custom simulation request",
        code: "INVALID_REQUEST",
        issues: parsed.error.issues.slice(0, 8),
      },
      { status: 400 },
    );
  }

  const rl = limiter.check(getClientIp(req.headers));
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          rl.reason === "DAILY_CAP_REACHED"
            ? "Daily custom simulation quota reached."
            : "Too many custom simulation requests. Please slow down.",
        code: rl.reason,
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSec) },
      },
    );
  }

  let result;
  try {
    result = await callProviderChain(buildCustomSimPrompt(parsed.data), {
      env,
      fetchImpl: deps.fetchImpl,
      geminiClientFactory: deps.geminiClientFactory,
    });
  } catch (err) {
    if (err instanceof NoProviderError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Custom simulation provider failed", code: "PROVIDER_ERROR" },
      { status: 502 },
    );
  }

  const rawHtml = extractHtmlFromProviderOutput(result.text);
  if (!rawHtml) {
    return NextResponse.json(
      { error: "Provider did not return valid HTML", code: "INVALID_HTML" },
      { status: 502 },
    );
  }

  const safeHtml = injectSandboxCsp(rawHtml);
  const byteLength = Buffer.byteLength(safeHtml, "utf8");
  if (byteLength > MAX_HTML_BYTES) {
    return NextResponse.json(
      {
        error: "Generated simulation exceeds the 64 KB limit",
        code: "SIM_TOO_LARGE",
        byteLength,
      },
      { status: 413 },
    );
  }

  return NextResponse.json({
    html: safeHtml,
    provider: result.provider,
    experimental: true,
  });
}

