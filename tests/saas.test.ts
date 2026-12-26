import { describe, expect, it } from "vitest";
import { getHealthPayload } from "@/lib/api/health";
import {
  CreateMarginNoteSchema,
  CreateTransformJobSchema,
  TickTransformJobSchema,
  UpdatePaperVisibilitySchema,
  UpdateProfileSchema,
  UpdateProgressSchema,
} from "@/lib/schemas/saas";
import {
  createDistributedRateLimiter,
  isUpstashConfigured,
} from "@/lib/security/distributed-rate-limit";
import { isSupabaseConfigured, safeNextPath } from "@/lib/supabase/config";

describe("Supabase auth & redirect helpers", () => {
  it("prevents open redirects in safeNextPath", () => {
    expect(safeNextPath("/library")).toBe("/library");
    expect(safeNextPath("/read/cloud/123e4567-e89b-12d3-a456-426614174000")).toBe(
      "/read/cloud/123e4567-e89b-12d3-a456-426614174000",
    );
    expect(safeNextPath("//evil.com/phish")).toBe("/library");
    expect(safeNextPath("https://evil.com")).toBe("/library");
    expect(safeNextPath("/\\evil")).toBe("/library");
    expect(safeNextPath(null)).toBe("/library");
  });

  it("reports Supabase and Upstash configuration booleans safely", () => {
    expect(isSupabaseConfigured({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(
      isSupabaseConfigured({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(true);

    expect(isUpstashConfigured({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(
      isUpstashConfigured({
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "tok",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(true);

    const health = getHealthPayload({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_secret_never_echo",
    } as unknown as NodeJS.ProcessEnv);
    expect(health.services).toEqual({ supabase: true, upstashRedis: false });
    expect(JSON.stringify(health)).not.toContain("sb_publishable_secret_never_echo");
  });
});

describe("distributed rate limiter fallback", () => {
  it("falls back cleanly to in-memory limiting when Upstash env vars are missing", async () => {
    const limiter = createDistributedRateLimiter({
      prefix: "test",
      windowSec: 60,
      maxPerIp: 2,
      dailyCap: 10,
      env: {} as unknown as NodeJS.ProcessEnv,
    });
    expect(limiter.backend).toBe("memory");
    expect((await limiter.check("1.2.3.4")).allowed).toBe(true);
    expect((await limiter.check("1.2.3.4")).allowed).toBe(true);
    const blocked = await limiter.check("1.2.3.4");
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toBe("IP_RATE_LIMITED");
    }
  });
});

describe("SaaS Zod schemas", () => {
  const uuid = "123e4567-e89b-12d3-a456-426614174000";

  it("validates progress, visibility, notes, jobs, and profile payloads", () => {
    expect(
      UpdateProgressSchema.safeParse({
        editionId: uuid,
        activeSectionId: "sec-1",
        completedSections: ["sec-0", "sec-1"],
        scrollPct: 45,
        depthMode: "deep",
      }).success,
    ).toBe(true);
    expect(
      UpdateProgressSchema.safeParse({ editionId: "not-a-uuid", scrollPct: 200 }).success,
    ).toBe(false);

    expect(UpdatePaperVisibilitySchema.safeParse({ visibility: "public" }).success).toBe(true);
    expect(UpdatePaperVisibilitySchema.safeParse({ visibility: "world" }).success).toBe(false);

    expect(
      CreateMarginNoteSchema.safeParse({
        editionId: uuid,
        sectionId: "sec-2",
        page: 4,
        noteText: "Check equation scaling variance proof.",
      }).success,
    ).toBe(true);
    expect(
      CreateMarginNoteSchema.safeParse({
        editionId: uuid,
        sectionId: "sec-2",
        noteText: "   ",
      }).success,
    ).toBe(false);

    expect(
      CreateTransformJobSchema.safeParse({ editionId: uuid, sectionIds: ["s1", "s2"] }).success,
    ).toBe(true);
    expect(
      TickTransformJobSchema.safeParse({ sectionId: "s1", outcome: "completed" }).success,
    ).toBe(true);
    expect(UpdateProfileSchema.safeParse({ displayName: "Aayush" }).success).toBe(true);
  });
});
