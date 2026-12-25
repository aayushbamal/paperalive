import fs from "node:fs";
import path from "node:path";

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
      groq: Boolean(env.GROQ_API_KEY?.trim()),
      openrouter: Boolean(env.OPENROUTER_API_KEY?.trim()),
      elevenlabs: Boolean(env.ELEVENLABS_API_KEY?.trim()),
    },
    showcaseCount: 4,
    publicDemoMode: env.PUBLIC_DEMO_MODE === "true",
    cacheWritable,
  };
}
