import { describe, expect, it } from "vitest";
import { getHealthPayload } from "@/lib/api/health";

describe("GET /api/health payload", () => {
  it("reports provider readiness strictly as booleans without leaking secrets", () => {
    const payload = getHealthPayload({
      GEMINI_API_KEY: "super-secret-value-never-leak",
      ELEVENLABS_API_KEY: "",
    } as unknown as NodeJS.ProcessEnv);

    expect(payload.status).toBe("ok");
    expect(payload.providers.gemini).toBe(true);
    expect(payload.providers.groq).toBe(false);
    expect(payload.providers.openrouter).toBe(false);
    expect(payload.providers.elevenlabs).toBe(false);
    expect(JSON.stringify(payload)).not.toContain("super-secret-value-never-leak");
  });
});
