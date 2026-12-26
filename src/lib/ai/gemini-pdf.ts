import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_GEMINI_MODEL = "gemini-3.6-flash";
const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_TOKENS = 32_768;

export class MissingGeminiKeyError extends Error {
  readonly code = "GEMINI_KEY_REQUIRED" as const;

  constructor(message = "GEMINI_API_KEY is required for native PDF analysis.") {
    super(message);
    this.name = "MissingGeminiKeyError";
  }
}

export interface GeminiPdfClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: Array<{
        role: string;
        parts: Array<
          | { inlineData: { mimeType: string; data: string } }
          | { text: string }
        >;
      }>;
      config: {
        responseMimeType: string;
        maxOutputTokens?: number;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ text?: string | null }>;
  };
}

export type GeminiPdfClientFactory = (apiKey: string) => GeminiPdfClientLike;

export interface CallGeminiPdfOptions {
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxOutputTokens?: number;
  geminiClientFactory?: GeminiPdfClientFactory;
}

export interface GeminiPdfResult {
  text: string;
  provider: "gemini";
  model: string;
}

export function hashPdfBytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function redactSecret(message: string, secret: string): string {
  if (!secret) return message;
  return message.split(secret).join("[REDACTED]");
}

function isRetryableModelError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 429 || status === 503 || status === 504 || status === 404) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|high demand|overloaded|aborted|timeout/i.test(msg);
}

export async function callGeminiWithPdf(
  pdfBytes: Uint8Array,
  prompt: string,
  opts: CallGeminiPdfOptions = {},
): Promise<GeminiPdfResult> {
  const env = opts.env ?? process.env;
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MissingGeminiKeyError();
  }

  const primaryModel = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const candidateModels =
    primaryModel === FALLBACK_GEMINI_MODEL
      ? [primaryModel]
      : [primaryModel, FALLBACK_GEMINI_MODEL];
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxOutputTokens = opts.maxOutputTokens ?? MAX_OUTPUT_TOKENS;
  const factory: GeminiPdfClientFactory =
    opts.geminiClientFactory ??
    ((key) => new GoogleGenAI({ apiKey: key }) as unknown as GeminiPdfClientLike);

  const client = factory(apiKey);
  const base64Pdf = Buffer.from(
    pdfBytes.buffer,
    pdfBytes.byteOffset,
    pdfBytes.byteLength,
  ).toString("base64");

  let lastError: unknown;
  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    try {
      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: "application/pdf",
                  data: base64Pdf,
                },
              },
              {
                text: prompt,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          maxOutputTokens,
          abortSignal: AbortSignal.timeout(timeoutMs),
        },
      });

      const text = response.text?.trim();
      if (!text) {
        throw new Error(`Gemini (${model}) returned an empty response.`);
      }
      return { text, provider: "gemini", model };
    } catch (err) {
      lastError = err;
      if (i < candidateModels.length - 1 && isRetryableModelError(err)) {
        continue;
      }
      break;
    }
  }

  const safeMsg = redactSecret(
    lastError instanceof Error ? lastError.message : "Gemini PDF request failed",
    apiKey,
  );
  throw new Error(safeMsg);
}
