import { GoogleGenAI } from "@google/genai";

export type EditionProviderName =
  | "gemini"
  | "nvidia"
  | "openrouter"
  | "groq"
  | "zai"
  | "prime_intellect"
  | "recursive";

export interface EditionLane {
  id: string;
  provider: EditionProviderName;
  model: string;
  tier: "primary" | "opportunistic";
  baseUrl?: string;
  apiKey: string;
  maxTokens: number;
  timeoutMs: number;
  /** True when the model spends tokens on hidden reasoning before JSON content. */
  isReasoningModel: boolean;
}

export interface EditionRouterResult {
  text: string;
  provider: EditionProviderName;
  model: string;
  laneId: string;
  latencyMs: number;
  attemptedLanes: string[];
}

export interface GeminiTextClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config: {
        responseMimeType: string;
        maxOutputTokens?: number;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ text?: string | null }>;
  };
}

export type GeminiTextClientFactory = (apiKey: string) => GeminiTextClientLike;

export interface EditionRouterOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiTextClientFactory;
  /** Spreads concurrent browser workers across separate quota buckets. */
  workerSlot?: number;
  /** Skip a specific lane (used when repairing a failed output on a fresh model). */
  excludeLaneId?: string;
  /** Prefer a specific provider first (e.g., Gemini for fast strict JSON repair). */
  preferProvider?: EditionProviderName;
  /** Cap total fallback attempts so one request cannot cascade across 9 lanes. */
  maxAttempts?: number;
  /** Hard total wall-clock budget across all attempts for one call. */
  totalBudgetMs?: number;
  /** Override clock for deterministic circuit-breaker tests. */
  now?: () => number;
  /** Override cooldown state map for isolated tests. */
  cooldowns?: Map<string, LaneCooldownEntry>;
  /** Override primary request timeout in ms. */
  timeoutMs?: number;
  /** Optional custom abort signal. */
  signal?: AbortSignal;
}

export interface LaneCooldownEntry {
  until: number;
  status: number | "TIMEOUT" | "EMPTY" | "ERROR";
  reason: string;
}

export class MissingEditionProviderError extends Error {
  readonly code = "NO_PROVIDER_CONFIGURED" as const;

  constructor(
    message = "No AI provider API key is configured. Set GEMINI_API_KEY, NVIDIA_API_KEY, OPENROUTER_API_KEY, or GROQ_API_KEY.",
  ) {
    super(message);
    this.name = "MissingEditionProviderError";
  }
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";

const DEFAULT_NVIDIA_VISION_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const DEFAULT_NVIDIA_REASONING_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
const DEFAULT_NVIDIA_FAST_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const DEFAULT_NVIDIA_VISUAL_MODEL = "z-ai/glm-5.3-flash";

const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const DEFAULT_OPENROUTER_BONUS_MODELS = [
  "z-ai/glm-5.3:free",
  "prime-intellect/intellect-4:free",
  "recursive/flint-v1.1:free",
];
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

const PRIMARY_TIMEOUT_MS = 45_000;
const OPPORTUNISTIC_TIMEOUT_MS = 18_000;
const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_TOTAL_BUDGET_MS = 90_000;
const MAX_REASONING_TOKENS = 16_384;
const MAX_GEMINI_TOKENS = 32_768;

const COOLDOWN_NOT_FOUND_MS = 30 * 60_000; // 404 / 401 / 403
const COOLDOWN_RATE_LIMIT_MS = 2 * 60_000; // 429
const COOLDOWN_TRANSIENT_MS = 3 * 60_000; // 502 / 503 / 504 / timeout / empty

const globalCooldowns = new Map<string, LaneCooldownEntry>();
let rrCursor = 0;

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  const clean = (raw?.trim() || fallback).replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(clean)) {
    return fallback;
  }
  return clean;
}

function parseCsvModels(raw: string | undefined, fallback: string[]): string[] {
  if (!raw?.trim()) return fallback;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 120);
}

function isUniquePush(lanes: EditionLane[], seen: Set<string>, lane: EditionLane): void {
  if (seen.has(lane.id)) return;
  seen.add(lane.id);
  lanes.push(lane);
}

export function getEditionConcurrency(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.EDITION_CONCURRENCY);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 6) {
    return parsed;
  }
  return 3;
}

/**
 * Builds the ordered fleet of provider/model lanes from server env vars.
 * Primary lanes are interleaved across distinct quota buckets so concurrent
 * chapter workers immediately spread across Gemini, NVIDIA NIM, OpenRouter,
 * Groq, and any directly configured lab endpoints.
 */
export function buildEditionLanes(env: NodeJS.ProcessEnv = process.env): EditionLane[] {
  const buckets: Record<string, EditionLane[]> = {};
  const bonus: EditionLane[] = [];
  const seen = new Set<string>();

  const pushBucket = (bucket: string, lane: EditionLane) => {
    if (seen.has(lane.id)) return;
    seen.add(lane.id);
    if (!buckets[bucket]) buckets[bucket] = [];
    buckets[bucket].push(lane);
  };

  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    pushBucket("gemini", {
      id: `gemini:${model}`,
      provider: "gemini",
      model,
      tier: "primary",
      apiKey: geminiKey,
      maxTokens: MAX_GEMINI_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: false,
    });
  }

  const nvidiaKey = env.NVIDIA_API_KEY?.trim();
  const nvidiaBase = normalizeBaseUrl(env.NVIDIA_BASE_URL, DEFAULT_NVIDIA_BASE_URL);
  if (nvidiaKey) {
    const visionModel = env.NVIDIA_MODEL_VISION?.trim() || DEFAULT_NVIDIA_VISION_MODEL;
    pushBucket("nvidia", {
      id: `nvidia:${visionModel}`,
      provider: "nvidia",
      model: visionModel,
      tier: "primary",
      baseUrl: nvidiaBase,
      apiKey: nvidiaKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    });

    const reasoningModel =
      env.NVIDIA_MODEL_REASONING?.trim() || DEFAULT_NVIDIA_REASONING_MODEL;
    // Reasoning-only & ultra checkpoints stall on multi-block JSON; keep them opportunistic.
    const reasoningKey = env.NVIDIA_REASONING_API_KEY?.trim() || nvidiaKey;
    const isSlowOrUnlinked = /nemotron-3-ultra|nano-omni.*reasoning/i.test(reasoningModel);
    const reasoningLane: EditionLane = {
      id: `nvidia:${reasoningModel}`,
      provider: "nvidia",
      model: reasoningModel,
      tier: isSlowOrUnlinked ? "opportunistic" : "primary",
      baseUrl: nvidiaBase,
      apiKey: reasoningKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: isSlowOrUnlinked ? OPPORTUNISTIC_TIMEOUT_MS : PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    };
    if (isSlowOrUnlinked) {
      isUniquePush(bonus, seen, reasoningLane);
    } else {
      pushBucket("nvidia", reasoningLane);
    }

    const fastModel = env.NVIDIA_MODEL_FAST?.trim() || DEFAULT_NVIDIA_FAST_MODEL;
    pushBucket("nvidia", {
      id: `nvidia:${fastModel}`,
      provider: "nvidia",
      model: fastModel,
      tier: "primary",
      baseUrl: nvidiaBase,
      apiKey: nvidiaKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    });

    const visualModel = env.NVIDIA_MODEL_VISUAL?.trim() || DEFAULT_NVIDIA_VISUAL_MODEL;
    isUniquePush(bonus, seen, {
      id: `nvidia:${visualModel}`,
      provider: "nvidia",
      model: visualModel,
      tier: "opportunistic",
      baseUrl: nvidiaBase,
      apiKey: nvidiaKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: OPPORTUNISTIC_TIMEOUT_MS,
      isReasoningModel: true,
    });
  }

  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  const openRouterBase = normalizeBaseUrl(
    env.OPENROUTER_BASE_URL,
    DEFAULT_OPENROUTER_BASE_URL,
  );
  if (openRouterKey) {
    const primaryOrModel = env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
    pushBucket("openrouter", {
      id: `openrouter:${primaryOrModel}`,
      provider: "openrouter",
      model: primaryOrModel,
      tier: "primary",
      baseUrl: openRouterBase,
      apiKey: openRouterKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    });

    const bonusModels = parseCsvModels(
      env.OPENROUTER_BONUS_MODELS,
      DEFAULT_OPENROUTER_BONUS_MODELS,
    );
    for (const model of bonusModels) {
      isUniquePush(bonus, seen, {
        id: `openrouter:${model}`,
        provider: "openrouter",
        model,
        tier: "opportunistic",
        baseUrl: openRouterBase,
        apiKey: openRouterKey,
        maxTokens: MAX_REASONING_TOKENS,
        timeoutMs: OPPORTUNISTIC_TIMEOUT_MS,
        isReasoningModel: true,
      });
    }
  }

  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const model = env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    pushBucket("groq", {
      id: `groq:${model}`,
      provider: "groq",
      model,
      tier: "primary",
      baseUrl: DEFAULT_GROQ_BASE_URL,
      apiKey: groqKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    });
  }

  const directLabs: Array<{
    provider: EditionProviderName;
    keyVar: string;
    baseVar: string;
    modelVar: string;
    defaultModel: string;
  }> = [
    {
      provider: "zai",
      keyVar: "ZAI_API_KEY",
      baseVar: "ZAI_BASE_URL",
      modelVar: "ZAI_MODEL",
      defaultModel: "glm-5.3",
    },
    {
      provider: "prime_intellect",
      keyVar: "PRIME_INTELLECT_API_KEY",
      baseVar: "PRIME_INTELLECT_BASE_URL",
      modelVar: "PRIME_INTELLECT_MODEL",
      defaultModel: "intellect-4",
    },
    {
      provider: "recursive",
      keyVar: "RECURSIVE_API_KEY",
      baseVar: "RECURSIVE_BASE_URL",
      modelVar: "RECURSIVE_MODEL",
      defaultModel: "flint-1.1",
    },
  ];

  for (const lab of directLabs) {
    const apiKey = env[lab.keyVar]?.trim();
    const rawBase = env[lab.baseVar]?.trim();
    if (!apiKey || !rawBase || !/^https:\/\/[a-z0-9.-]+/i.test(rawBase)) continue;
    const model = env[lab.modelVar]?.trim() || lab.defaultModel;
    pushBucket(lab.provider, {
      id: `${lab.provider}:${model}`,
      provider: lab.provider,
      model,
      tier: "primary",
      baseUrl: rawBase.replace(/\/+$/, ""),
      apiKey,
      maxTokens: MAX_REASONING_TOKENS,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      isReasoningModel: true,
    });
  }

  // Interleave bucket queues round-robin so index 0, 1, 2 hit different quota buckets!
  const bucketOrder = [
    "gemini",
    "nvidia",
    "openrouter",
    "groq",
    "zai",
    "prime_intellect",
    "recursive",
  ].filter((k) => (buckets[k]?.length ?? 0) > 0);

  const interleaved: EditionLane[] = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const key of bucketOrder) {
      const lane = buckets[key][round];
      if (lane) {
        interleaved.push(lane);
        added = true;
      }
    }
    round++;
  }

  return [...interleaved, ...bonus];
}

export function getEditionPoolSummary(env: NodeJS.ProcessEnv = process.env) {
  const lanes = buildEditionLanes(env);
  const nowMs = Date.now();
  const providers = Array.from(new Set(lanes.map((l) => l.provider)));
  return {
    totalLanes: lanes.length,
    primaryLanes: lanes.filter((l) => l.tier === "primary").length,
    opportunisticLanes: lanes.filter((l) => l.tier === "opportunistic").length,
    healthyLanes: lanes.filter((l) => {
      const cd = globalCooldowns.get(l.id);
      return !cd || cd.until <= nowMs;
    }).length,
    providers,
    concurrency: getEditionConcurrency(env),
  };
}

export function resetEditionRouterState(): void {
  globalCooldowns.clear();
  rrCursor = 0;
}

function redactSecrets(message: string, secrets: string[]): string {
  let out = message;
  for (const s of secrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join("[REDACTED]");
    }
  }
  out = out.replace(/account '[^']+'/gi, "account '[REDACTED]'");
  return out.slice(0, 260);
}

class LaneCallError extends Error {
  constructor(
    message: string,
    readonly status: LaneCooldownEntry["status"],
    readonly cooldownMs: number,
  ) {
    super(message);
    this.name = "LaneCallError";
  }
}

function classifyHttpCooldown(status: number): number {
  if (status === 404 || status === 401 || status === 403) return COOLDOWN_NOT_FOUND_MS;
  if (status === 429) return COOLDOWN_RATE_LIMIT_MS;
  return COOLDOWN_TRANSIENT_MS;
}

function classifyThrownError(err: unknown, secrets: string[]): LaneCallError {
  if (err instanceof LaneCallError) return err;
  const rawStatus = (err as { status?: number })?.status;
  const rawMsg = redactSecrets(err instanceof Error ? err.message : String(err), secrets);
  if (typeof rawStatus === "number" && rawStatus >= 400) {
    return new LaneCallError(`HTTP ${rawStatus}: ${rawMsg}`, rawStatus, classifyHttpCooldown(rawStatus));
  }
  if (/abort|timeout/i.test(rawMsg)) {
    return new LaneCallError("Request timed out", "TIMEOUT", COOLDOWN_TRANSIENT_MS);
  }
  if (/\b429\b|rate[- ]?limit/i.test(rawMsg)) {
    return new LaneCallError(rawMsg, 429, COOLDOWN_RATE_LIMIT_MS);
  }
  if (/\b404\b|not found/i.test(rawMsg)) {
    return new LaneCallError(rawMsg, 404, COOLDOWN_NOT_FOUND_MS);
  }
  if (/\b50[234]\b|high demand|overloaded|unavailable/i.test(rawMsg)) {
    return new LaneCallError(rawMsg, 503, COOLDOWN_TRANSIENT_MS);
  }
  return new LaneCallError(rawMsg, "ERROR", COOLDOWN_TRANSIENT_MS);
}

function createTimeoutSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!external) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeoutSignal, external]);
  }
  return timeoutSignal;
}

async function callGeminiTextLane(
  lane: EditionLane,
  prompt: string,
  timeoutMs: number,
  opts: EditionRouterOptions,
): Promise<string> {
  const client: GeminiTextClientLike = opts.geminiClientFactory
    ? opts.geminiClientFactory(lane.apiKey)
    : (new GoogleGenAI({ apiKey: lane.apiKey }) as unknown as GeminiTextClientLike);

  const response = await client.models.generateContent({
    model: lane.model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      maxOutputTokens: lane.maxTokens,
      abortSignal: createTimeoutSignal(timeoutMs, opts.signal),
    },
  });

  const text = response.text?.trim() ?? "";
  if (!text) {
    throw new LaneCallError("Empty response text", "EMPTY", COOLDOWN_TRANSIENT_MS);
  }
  return text;
}

interface OpenAiCompatPayload {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
    };
  }>;
}

async function callOpenAiCompatLane(
  lane: EditionLane,
  prompt: string,
  timeoutMs: number,
  opts: EditionRouterOptions,
  secrets: string[],
): Promise<string> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const url = `${lane.baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${lane.apiKey}`,
  };
  if (lane.provider === "openrouter") {
    headers["X-Title"] = "PaperAlive";
  }

  const payload: Record<string, unknown> = {
    model: lane.model,
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    max_tokens: lane.maxTokens,
    temperature: 0.2,
  };
  // Disable hidden thinking scratchpads on large JSON synthesis (6x-18x faster, zero truncation)
  if (lane.provider === "nvidia" && lane.isReasoningModel) {
    payload.chat_template_kwargs = { enable_thinking: false };
  } else if (lane.provider === "openrouter" && lane.isReasoningModel) {
    payload.reasoning = { enabled: false };
  }

  const res = await fetchImpl(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: createTimeoutSignal(timeoutMs, opts.signal),
  });

  if (!res.ok) {
    const bodyText = redactSecrets(await res.text().catch(() => ""), secrets);
    throw new LaneCallError(
      `HTTP ${res.status}${bodyText ? ` ${bodyText.slice(0, 120)}` : ""}`,
      res.status,
      classifyHttpCooldown(res.status),
    );
  }

  const json = (await res.json()) as OpenAiCompatPayload;
  const choice = json.choices?.[0];
  const content = typeof choice?.message?.content === "string" ? choice.message.content.trim() : "";
  if (!content) {
    const why =
      choice?.finish_reason === "length"
        ? "Empty content (reasoning exhausted max_tokens)"
        : "Empty completion content";
    throw new LaneCallError(why, "EMPTY", COOLDOWN_TRANSIENT_MS);
  }
  return content;
}

function orderLanes(
  lanes: EditionLane[],
  cooldowns: Map<string, LaneCooldownEntry>,
  nowMs: number,
  workerSlot: number | undefined,
  excludeLaneId: string | undefined,
  preferProvider?: EditionProviderName,
): EditionLane[] {
  const active = lanes.filter((l) => l.id !== excludeLaneId);
  const primaries = active.filter((l) => l.tier === "primary");
  const opportunistics = active.filter((l) => l.tier === "opportunistic");

  const startIdx =
    primaries.length > 0
      ? typeof workerSlot === "number" && Number.isInteger(workerSlot) && workerSlot >= 0
        ? workerSlot % primaries.length
        : rrCursor++ % primaries.length
      : 0;

  const rotatedPrimaries =
    primaries.length > 0
      ? [...primaries.slice(startIdx), ...primaries.slice(0, startIdx)]
      : [];

  const isHealthy = (lane: EditionLane) => {
    const cd = cooldowns.get(lane.id);
    return !cd || cd.until <= nowMs;
  };

  // Order: healthy primary lanes (bucket-interleaved) -> healthy opportunistic -> cooled primaries as last resort
  const healthyPrimaries = rotatedPrimaries.filter(isHealthy);
  const healthyOpportunistics = opportunistics.filter(isHealthy);
  const cooledPrimaries = rotatedPrimaries.filter((l) => !isHealthy(l));

  const combined =
    healthyPrimaries.length + healthyOpportunistics.length > 0
      ? [...healthyPrimaries, ...healthyOpportunistics]
      : [...cooledPrimaries, ...opportunistics];

  if (!preferProvider) return combined;
  return [
    ...combined.filter((l) => l.provider === preferProvider),
    ...combined.filter((l) => l.provider !== preferProvider),
  ];
}

export async function callEditionRouter(
  prompt: string,
  opts: EditionRouterOptions = {},
): Promise<EditionRouterResult> {
  const env = opts.env ?? process.env;
  const lanes = buildEditionLanes(env);
  if (lanes.length === 0) {
    throw new MissingEditionProviderError();
  }

  const cooldowns = opts.cooldowns ?? globalCooldowns;
  const now = opts.now ?? (() => Date.now());
  const secrets = lanes.map((l) => l.apiKey);
  const callStartedAt = now();
  const totalBudgetMs = opts.totalBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS;
  const maxAttempts = opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const ordered = orderLanes(
    lanes,
    cooldowns,
    callStartedAt,
    opts.workerSlot,
    opts.excludeLaneId,
    opts.preferProvider,
  );
  const attemptList = (ordered.length > 0 ? ordered : lanes).slice(0, maxAttempts);

  const errors: string[] = [];
  const attemptedLanes: string[] = [];

  for (const lane of attemptList) {
    const remainingBudget = totalBudgetMs - (now() - callStartedAt);
    if (remainingBudget < 1_000) {
      errors.push("total budget exhausted");
      break;
    }

    attemptedLanes.push(lane.id);
    const t0 = now();
    const laneCap =
      lane.tier === "opportunistic"
        ? Math.min(lane.timeoutMs, opts.timeoutMs ?? lane.timeoutMs)
        : opts.timeoutMs ?? lane.timeoutMs;
    const timeoutMs = Math.max(1_000, Math.min(laneCap, remainingBudget));

    try {
      const text =
        lane.provider === "gemini"
          ? await callGeminiTextLane(lane, prompt, timeoutMs, opts)
          : await callOpenAiCompatLane(lane, prompt, timeoutMs, opts, secrets);

      // Clear any stale cooldown on success
      cooldowns.delete(lane.id);

      return {
        text,
        provider: lane.provider,
        model: lane.model,
        laneId: lane.id,
        latencyMs: Math.max(0, now() - t0),
        attemptedLanes,
      };
    } catch (err) {
      const classified = classifyThrownError(err, secrets);
      cooldowns.set(lane.id, {
        until: now() + classified.cooldownMs,
        status: classified.status,
        reason: classified.message,
      });
      errors.push(`${lane.id}: ${classified.message}`);
    }
  }

  throw new Error(`All configured AI edition lanes failed (${errors.join("; ")})`);
}
