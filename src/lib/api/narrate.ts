import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  getDefaultCacheRoot,
  readCachedAudio,
  writeCachedAudio,
} from "@/lib/cache/server-cache";
import { NarrateRequestSchema } from "@/lib/schemas/simulation";
import {
  checkDemoPin,
  createRateLimiter,
  getClientIp,
} from "@/lib/security/rate-limit";

const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"; // George
const DEFAULT_MODEL_ID = "eleven_flash_v2_5";
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

const VOICE_ALLOWLIST = new Set([
  DEFAULT_VOICE_ID,
  "EXAVITQu4vr4xnSDxMaL", // Sarah
  "pNInz6obpgDQGcFmaJgB", // Adam
  "21m00Tcm4TlvDq8ikWAM", // Rachel
  "TxGEqnHWrfWFTfGW9XjX", // Josh
]);

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const defaultNarrateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerIp: 20,
  dailyCap: parsePositiveInt(process.env.DAILY_NARRATE_CAP, 60),
});

export interface NarrateDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  cacheRoot?: string;
  showcaseAudioRoot?: string;
  rateLimiter?: ReturnType<typeof createRateLimiter>;
}

function readBundledShowcaseAudio(
  showcaseKey: string,
  showcaseAudioRoot: string,
): Buffer | null {
  try {
    const safeRoot = path.resolve(showcaseAudioRoot);
    const candidate = path.resolve(safeRoot, `${showcaseKey}.mp3`);
    if (!candidate.startsWith(safeRoot + path.sep)) return null;
    if (!fs.existsSync(candidate)) return null;
    return fs.readFileSync(candidate);
  } catch {
    return null;
  }
}

function audioResponse(bytes: Buffer, cacheStatus: "BUNDLED" | "HIT" | "MISS"): Response {
  const payload = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(payload).set(bytes);
  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=86400",
      "X-PaperAlive-Cache": cacheStatus,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function handleNarrate(
  req: Request,
  deps: NarrateDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const cacheRoot = deps.cacheRoot ?? getDefaultCacheRoot();
  const showcaseAudioRoot =
    deps.showcaseAudioRoot ?? path.join(process.cwd(), "public", "showcase", "audio");
  const limiter = deps.rateLimiter ?? defaultNarrateLimiter;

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

  const parsed = NarrateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid narration request (text must be 1..280 characters)",
        code: "INVALID_REQUEST",
        issues: parsed.error.issues.slice(0, 4),
      },
      { status: 400 },
    );
  }

  const { text, showcaseKey } = parsed.data;

  if (showcaseKey) {
    const bundled = readBundledShowcaseAudio(showcaseKey, showcaseAudioRoot);
    if (bundled) {
      return audioResponse(bundled, "BUNDLED");
    }
  }

  const envVoiceId = env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  const modelId = env.ELEVENLABS_MODEL?.trim() || DEFAULT_MODEL_ID;
  const allowedVoices = new Set([...VOICE_ALLOWLIST, envVoiceId]);
  const voiceId =
    parsed.data.voiceId && allowedVoices.has(parsed.data.voiceId)
      ? parsed.data.voiceId
      : envVoiceId;

  const cacheKey = crypto
    .createHash("sha256")
    .update(`${voiceId}:${modelId}:${text}`)
    .digest("hex");

  const cached = readCachedAudio(cacheKey, cacheRoot);
  if (cached) {
    return audioResponse(cached, "HIT");
  }

  const rl = limiter.check(getClientIp(req.headers));
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          rl.reason === "DAILY_CAP_REACHED"
            ? "Daily narration quota reached. Using captions/browser voice."
            : "Too many narration requests. Please slow down.",
        code: rl.reason,
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSec) },
      },
    );
  }

  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "ElevenLabs API key is not configured",
        code: "ELEVENLABS_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetchImpl(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: modelId,
        }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to reach narration service", code: "UPSTREAM_ERROR" },
      { status: 502 },
    );
  }

  if (upstream.status === 429) {
    return NextResponse.json(
      { error: "Narration upstream rate limit reached", code: "UPSTREAM_RATE_LIMITED" },
      { status: 429 },
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Narration synthesis failed", code: "ELEVENLABS_ERROR" },
      { status: 502 },
    );
  }

  const audioBuffer = Buffer.from(await upstream.arrayBuffer());
  if (audioBuffer.byteLength === 0 || audioBuffer.byteLength > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Invalid audio payload returned by provider", code: "INVALID_AUDIO" },
      { status: 502 },
    );
  }

  writeCachedAudio(cacheKey, audioBuffer, cacheRoot);

  return audioResponse(audioBuffer, "MISS");
}

