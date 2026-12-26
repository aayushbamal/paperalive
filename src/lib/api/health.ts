import fs from "node:fs";
import path from "node:path";
import { getEditionPoolSummary } from "@/lib/ai/edition-router";
import { isUpstashConfigured } from "@/lib/security/distributed-rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export function getHealthPayload(env: NodeJS.ProcessEnv = process.env) {
  let cacheWritable = false;
  try {
    const cacheDir = path.join(process.cwd(), ".cache");
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.accessSync(cacheDir, fs.constants.W_OK);
    cacheWritable = true;
  } catch {
    cacheWritable = false;
  }

  return {
    status: "ok" as const,
    providers: {
      gemini: Boolean(env.GEMINI_API_KEY?.trim()),
      nvidia: Boolean(env.NVIDIA_API_KEY?.trim()),
      groq: Boolean(env.GROQ_API_KEY?.trim()),
      openrouter: Boolean(env.OPENROUTER_API_KEY?.trim()),
      zai: Boolean(env.ZAI_API_KEY?.trim() && env.ZAI_BASE_URL?.trim()),
      primeIntellect: Boolean(
        env.PRIME_INTELLECT_API_KEY?.trim() && env.PRIME_INTELLECT_BASE_URL?.trim(),
      ),
      recursive: Boolean(
        env.RECURSIVE_API_KEY?.trim() && env.RECURSIVE_BASE_URL?.trim(),
      ),
      elevenlabs: Boolean(env.ELEVENLABS_API_KEY?.trim()),
    },
    services: {
      supabase: isSupabaseConfigured(env),
      upstashRedis: isUpstashConfigured(env),
    },
    editionPool: getEditionPoolSummary(env),
    showcaseCount: 4,
    publicDemoMode: env.PUBLIC_DEMO_MODE === "true",
    cacheWritable,
  };
}
