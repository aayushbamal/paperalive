import { createHash } from "node:crypto";
import { GoogleGenAI, type Content } from "@google/genai";

const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class MissingGeminiKeyError extends Error {
  readonly code = "GEMINI_KEY_REQUIRED" as const;

  constructor(
    message = "GEMINI_API_KEY is required for full-paper native PDF analysis.",
  ) {
    super(message);
    this.name = "MissingGeminiKeyError";
  }
}

export interface GeminiPdfClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: Content[];
      config?: {
        responseMimeType?: string;
        abortSignal?: AbortSignal;
      };
    }): Promise<{ text?: string | null }>;
  };
}

export type GeminiPdfClientFactory = (apiKey: string) => GeminiPdfClientLike;

export interface CallGeminiPdfOptions {
  env?: NodeJS.ProcessEnv;
  geminiClientFactory?: GeminiPdfClientFactory;
  timeoutMs?: number;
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
  if (!secret || secret.length < 4) return message;
  return message.split(secret).join("[REDACTED]");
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

  const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const base64Pdf = Buffer.from(
    pdfBytes.buffer,
    pdfBytes.byteOffset,
    pdfBytes.byteLength,
  ).toString("base64");

  const client: GeminiPdfClientLike = opts.geminiClientFactory
    ? opts.geminiClientFactory(apiKey)
    : new GoogleGenAI({ apiKey });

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
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });

    const text = response.text?.trim() ?? "";
    if (!text) {
      throw new Error("Empty response text from Gemini");
    }

    return { text, provider: "gemini", model };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    throw new Error(`gemini: ${redactSecret(raw, apiKey).slice(0, 240)}`);
  }
}
