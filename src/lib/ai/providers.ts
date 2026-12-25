import { GoogleGenAI } from "@google/genai";

export type ProviderName = "gemini" | "groq" | "openrouter";

export interface ProviderResult {
  text: string;
  provider: ProviderName;
}

export class NoProviderError extends Error {
  readonly code = "NO_PROVIDER_CONFIGURED" as const;

  constructor(
    message = "No AI provider API key is configured. Set GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY.",
  ) {
    super(message);
    this.name = "NoProviderError";
  }
}

export interface GeminiClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config?: {
        responseMimeType?: string;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ text?: string | null }>;
  };
}

export type GeminiClientFactory = (apiKey: string) => GeminiClientLike;

export interface ProviderChainOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  geminiClientFactory?: GeminiClientFactory;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const DEFAULT_OPENROUTER_MODEL = "openrouter/free";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";

export function extractJsonObject(raw: string): string {
  let cleaned = raw.trim();

  // Strip surrounding markdown code fences (e.g. ```json ... ``` or ``` ... ```)
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
    return cleaned;
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1).trim();
  }

  return cleaned;
}

function redactSecret(message: string, secret: string): string {
  if (!secret || secret.length < 4) return message;
  return message.split(secret).join("[REDACTED]");
}

function formatSafeError(provider: ProviderName, err: unknown, apiKey: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  const redacted = redactSecret(raw, apiKey).slice(0, 240);
  return `${provider}: ${redacted}`;
}

interface OpenAiCompatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

async function callGemini(
  prompt: string,
  apiKey: string,
  model: string,
  timeoutMs: number,
  factory?: GeminiClientFactory,
): Promise<string> {
  const client: GeminiClientLike = factory
    ? factory(apiKey)
    : new GoogleGenAI({ apiKey });

  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });

  const text = response.text?.trim() ?? "";
  if (!text) {
    throw new Error("Empty response text");
  }
  return text;
}

async function callOpenAiCompatible(
  url: string,
  prompt: string,
  apiKey: string,
  model: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<string> {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const json = (await res.json()) as OpenAiCompatResponse;
  const text = json.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new Error("Empty completion content");
  }
  return text;
}

export async function callProviderChain(
  prompt: string,
  opts: ProviderChainOptions = {},
): Promise<ProviderResult> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const candidates: Array<{
    provider: ProviderName;
    apiKey: string;
    run: () => Promise<string>;
  }> = [];

  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    candidates.push({
      provider: "gemini",
      apiKey: geminiKey,
      run: () => callGemini(prompt, geminiKey, model, timeoutMs, opts.geminiClientFactory),
    });
  }

  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const model = env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    candidates.push({
      provider: "groq",
      apiKey: groqKey,
      run: () => callOpenAiCompatible(GROQ_CHAT_URL, prompt, groqKey, model, timeoutMs, fetchImpl),
    });
  }

  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey) {
    const model = env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
    candidates.push({
      provider: "openrouter",
      apiKey: openRouterKey,
      run: () =>
        callOpenAiCompatible(
          OPENROUTER_CHAT_URL,
          prompt,
          openRouterKey,
          model,
          timeoutMs,
          fetchImpl,
        ),
    });
  }

  if (candidates.length === 0) {
    throw new NoProviderError();
  }

  const errors: string[] = [];
  for (const candidate of candidates) {
    try {
      const text = await candidate.run();
      return { text, provider: candidate.provider };
    } catch (err) {
      errors.push(formatSafeError(candidate.provider, err, candidate.apiKey));
    }
  }

  throw new Error(`All configured AI providers failed (${errors.join("; ")})`);
}
