import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildEditionLanes,
  callEditionRouter,
  getEditionPoolSummary,
  MissingEditionProviderError,
  resetEditionRouterState,
  type LaneCooldownEntry,
} from "@/lib/ai/edition-router";

const FULL_ENV = {
  GEMINI_API_KEY: "gem-secret-key-12345",
  NVIDIA_API_KEY: "nvapi-secret-key-12345",
  OPENROUTER_API_KEY: "or-secret-key-12345",
  GROQ_API_KEY: "gsk-secret-key-12345",
  EDITION_CONCURRENCY: "3",
} as unknown as NodeJS.ProcessEnv;

function makeJsonResponse(content: string, finishReason = "stop") {
  return new Response(
    JSON.stringify({
      choices: [{ finish_reason: finishReason, message: { content } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

beforeEach(() => {
  resetEditionRouterState();
});

describe("buildEditionLanes", () => {
  it("interleaves primary lanes across distinct quota buckets and keeps bonus lanes opportunistic", () => {
    const lanes = buildEditionLanes(FULL_ENV);
    const primaries = lanes.filter((l) => l.tier === "primary");
    const bonus = lanes.filter((l) => l.tier === "opportunistic");

    // Round 0 must hit 4 distinct providers before repeating NVIDIA
    expect(primaries.slice(0, 4).map((l) => l.provider)).toEqual([
      "gemini",
      "nvidia",
      "openrouter",
      "groq",
    ]);

    expect(primaries.some((l) => l.model === "nvidia/nemotron-3.5-super-vl-120b-a12b")).toBe(true);
    expect(primaries.some((l) => l.model === "nvidia/nemotron-3.5-lightning-30b-a3b")).toBe(true);
    expect(primaries.some((l) => l.model === "nvidia/nemotron-3.5-super-vl:free")).toBe(true);

    expect(bonus.some((l) => l.model === "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning")).toBe(true);
    expect(bonus.some((l) => l.model === "z-ai/glm-5.3:free")).toBe(true);
    expect(bonus.some((l) => l.model === "prime-intellect/intellect-4:free")).toBe(true);
    expect(bonus.some((l) => l.model === "recursive/flint-v1.1:free")).toBe(true);
    expect(bonus.some((l) => l.model === "z-ai/glm-5.3-flash")).toBe(true);
  });

  it("moves nemotron-3-ultra to opportunistic tier when explicitly configured", () => {
    const lanes = buildEditionLanes({
      NVIDIA_API_KEY: "nvapi-secret-key-99999",
      NVIDIA_MODEL_REASONING: "nvidia/nemotron-3-ultra-550b-a55b",
    } as unknown as NodeJS.ProcessEnv);
    const ultra = lanes.find((l) => l.model === "nvidia/nemotron-3-ultra-550b-a55b");
    expect(ultra).toBeDefined();
    expect(ultra?.tier).toBe("opportunistic");
  });

  it("reports safe pool summary without leaking secrets", () => {
    const summary = getEditionPoolSummary(FULL_ENV);
    expect(summary.primaryLanes).toBe(5);
    expect(summary.opportunisticLanes).toBe(5);
    expect(summary.concurrency).toBe(3);
    expect(summary.providers).toEqual(["gemini", "nvidia", "openrouter", "groq"]);
    expect(JSON.stringify(summary)).not.toContain("secret-key");
  });
});

describe("callEditionRouter", () => {
  it("throws MissingEditionProviderError when zero keys are configured", async () => {
    await expect(
      callEditionRouter("hello", { env: {} as unknown as NodeJS.ProcessEnv }),
    ).rejects.toBeInstanceOf(MissingEditionProviderError);
  });

  it("spreads concurrent workerSlot values across different quota buckets", async () => {
    const geminiCall = vi.fn(async () => ({ text: '{"ok":"gemini"}' }));
    const fetchMock = vi.fn(async () => makeJsonResponse('{"ok":"openai"}')) as unknown as typeof fetch;

    const r0 = await callEditionRouter("prompt", {
      env: FULL_ENV,
      workerSlot: 0,
      geminiClientFactory: () => ({ models: { generateContent: geminiCall } }),
      fetchImpl: fetchMock,
    });
    const r1 = await callEditionRouter("prompt", {
      env: FULL_ENV,
      workerSlot: 1,
      geminiClientFactory: () => ({ models: { generateContent: geminiCall } }),
      fetchImpl: fetchMock,
    });
    const r2 = await callEditionRouter("prompt", {
      env: FULL_ENV,
      workerSlot: 2,
      geminiClientFactory: () => ({ models: { generateContent: geminiCall } }),
      fetchImpl: fetchMock,
    });

    expect(r0.provider).toBe("gemini");
    expect(r1.provider).toBe("nvidia");
    expect(r2.provider).toBe("openrouter");
  });

  it("cools down 404 and 429 lanes, skips them on subsequent calls, and recovers after expiry", async () => {
    let clock = 1_000_000;
    const cooldowns = new Map<string, LaneCooldownEntry>();
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      if (body.model === "nvidia/nemotron-3.5-super-vl-120b-a12b") {
        if (clock < 1_000_000 + 130_000) {
          return new Response("rate limited", { status: 429 });
        }
        return makeJsonResponse('{"recovered":true}');
      }
      if (body.model === "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning") {
        return new Response("not found for account 'abc123'", { status: 404 });
      }
      return makeJsonResponse('{"fallback":true}');
    }) as unknown as typeof fetch;

    const env = { NVIDIA_API_KEY: "nvapi-secret-key-12345" } as unknown as NodeJS.ProcessEnv;

    const first = await callEditionRouter("p", {
      env,
      workerSlot: 0,
      fetchImpl: fetchMock,
      cooldowns,
      now: () => clock,
    });
    expect(first.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(first.attemptedLanes).toEqual([
      "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia:nvidia/nemotron-3.5-lightning-30b-a3b",
    ]);

    // Immediate next call must skip cooled super-vl right away
    const second = await callEditionRouter("p", {
      env,
      workerSlot: 0,
      fetchImpl: fetchMock,
      cooldowns,
      now: () => clock + 5_000,
    });
    expect(second.attemptedLanes).toEqual(["nvidia:nvidia/nemotron-3.5-lightning-30b-a3b"]);

    // After 429 cooldown (2 min) expires, super-vl recovers while 404 nano stays cooled (30 min)
    clock += 130_000;
    const third = await callEditionRouter("p", {
      env,
      workerSlot: 0,
      fetchImpl: fetchMock,
      cooldowns,
      now: () => clock,
    });
    expect(third.model).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    expect(third.text).toBe('{"recovered":true}');
  });

  it("fails over cleanly when a reasoning model exhausts max_tokens with empty content and disables thinking", async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model?: string;
        max_tokens?: number;
        chat_template_kwargs?: { enable_thinking?: boolean };
      };
      expect(body.max_tokens).toBeGreaterThanOrEqual(8192);
      expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
      if (body.model === "nvidia/nemotron-3.5-super-vl-120b-a12b") {
        return makeJsonResponse("", "length");
      }
      return makeJsonResponse('{"sectionId":"s1","blocks":[]}');
    }) as unknown as typeof fetch;

    const res = await callEditionRouter("p", {
      env: { NVIDIA_API_KEY: "nvapi-secret-key-12345" } as unknown as NodeJS.ProcessEnv,
      workerSlot: 0,
      fetchImpl: fetchMock,
    });
    expect(res.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(res.attemptedLanes).toHaveLength(2);
  });

  it("sends reasoning:{enabled:false} on OpenRouter calls", async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        reasoning?: { enabled?: boolean };
      };
      expect(body.reasoning).toEqual({ enabled: false });
      return makeJsonResponse('{"ok":true}');
    }) as unknown as typeof fetch;

    const res = await callEditionRouter("p", {
      env: { OPENROUTER_API_KEY: "or-secret-key-12345" } as unknown as NodeJS.ProcessEnv,
      fetchImpl: fetchMock,
    });
    expect(res.provider).toBe("openrouter");
  });

  it("redacts API keys and account IDs from aggregated errors", async () => {
    const env = { NVIDIA_API_KEY: "nvapi-super-secret-xyz" } as unknown as NodeJS.ProcessEnv;
    const fetchMock = vi.fn(async () =>
      new Response("bad key nvapi-super-secret-xyz for account 'acct-999'", { status: 401 }),
    ) as unknown as typeof fetch;

    await expect(
      callEditionRouter("p", { env, fetchImpl: fetchMock }),
    ).rejects.toThrow(/\[REDACTED\]/);

    try {
      await callEditionRouter("p", { env, fetchImpl: fetchMock });
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).not.toContain("nvapi-super-secret-xyz");
      expect(msg).not.toContain("acct-999");
    }
  });
});
