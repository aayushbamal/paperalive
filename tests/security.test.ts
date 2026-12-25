import { describe, expect, it } from "vitest";
import path from "node:path";
import { validateArxivId, isAllowedArxivRedirect } from "@/lib/security/arxiv";
import { createRateLimiter, checkDemoPin } from "@/lib/security/rate-limit";
import { resolveSafeCachePath, isValidSha256Hex } from "@/lib/cache/server-cache";

describe("arxiv SSRF protection", () => {
  it("accepts valid modern and legacy arXiv IDs and URLs", () => {
    expect(validateArxivId("1706.03762")).toBe("1706.03762");
    expect(validateArxivId("https://arxiv.org/abs/1706.03762v7")).toBe("1706.03762v7");
    expect(validateArxivId("https://arxiv.org/pdf/2301.08222.pdf")).toBe("2301.08222");
    expect(validateArxivId("cs/9901001")).toBe("cs/9901001");
  });

  it("rejects arbitrary URLs, internal IPs, and injection attempts", () => {
    for (const bad of [
      "http://127.0.0.1/secret.pdf",
      "http://169.254.169.254/latest/meta-data/",
      "https://evil.com/pdf/1706.03762",
      "https://arxiv.org.evil.com/pdf/1706.03762",
      "../../etc/passwd",
      "javascript:alert(1)",
    ]) {
      expect(validateArxivId(bad)).toBeNull();
    }
  });

  it("allows HTTPS redirects strictly to arxiv.org or export.arxiv.org", () => {
    expect(isAllowedArxivRedirect("https://arxiv.org/pdf/1706.03762.pdf")).toBe(true);
    expect(isAllowedArxivRedirect("https://export.arxiv.org/pdf/1706.03762")).toBe(true);
    expect(isAllowedArxivRedirect("http://arxiv.org/pdf/1706.03762")).toBe(false);
    expect(isAllowedArxivRedirect("https://attacker.example/pdf")).toBe(false);
  });
});

describe("server-cache path traversal guard", () => {
  const validHash = "a".repeat(64);

  it("accepts strictly 64-char lowercase hex hashes", () => {
    expect(isValidSha256Hex(validHash)).toBe(true);
    expect(isValidSha256Hex("../" + "a".repeat(61))).toBe(false);
    const resolved = resolveSafeCachePath("/tmp/cache", "specs", validHash, ".json");
    expect(resolved.endsWith(path.join("specs", `${validHash}.json`))).toBe(true);
  });

  it("throws on traversal or malformed hashes", () => {
    expect(() => resolveSafeCachePath("/tmp/cache", "specs", "../evil", ".json")).toThrow();
    expect(() => resolveSafeCachePath("/tmp/cache", "audio", "Z".repeat(64), ".mp3")).toThrow();
  });
});

describe("rate-limit & PUBLIC_DEMO_MODE", () => {
  it("enforces per-IP limits and global daily caps", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxPerIp: 2, dailyCap: 3 });
    expect(limiter.check("1.1.1.1", 0).allowed).toBe(true);
    expect(limiter.check("1.1.1.1", 1000).allowed).toBe(true);
    const blockedIp = limiter.check("1.1.1.1", 2000);
    expect(blockedIp.allowed).toBe(false);
    if (!blockedIp.allowed) expect(blockedIp.reason).toBe("IP_RATE_LIMITED");

    expect(limiter.check("2.2.2.2", 3000).allowed).toBe(true);
    const blockedDaily = limiter.check("3.3.3.3", 4000);
    expect(blockedDaily.allowed).toBe(false);
    if (!blockedDaily.allowed) expect(blockedDaily.reason).toBe("DAILY_CAP_REACHED");
  });

  it("enforces demo PIN only when PUBLIC_DEMO_MODE=true", () => {
    expect(checkDemoPin(new Headers(), { PUBLIC_DEMO_MODE: "false" } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(checkDemoPin(new Headers(), { PUBLIC_DEMO_MODE: "true", DEMO_ACCESS_PIN: "4242" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(
      checkDemoPin(new Headers({ "x-demo-pin": "4242" }), { PUBLIC_DEMO_MODE: "true", DEMO_ACCESS_PIN: "4242" } as unknown as NodeJS.ProcessEnv),
    ).toBe(true);
  });
});
