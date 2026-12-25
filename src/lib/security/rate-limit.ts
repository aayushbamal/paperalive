export interface RateLimitResult {
  allowed: true;
}

export interface RateLimitBlocked {
  allowed: false;
  reason: "IP_RATE_LIMITED" | "DAILY_CAP_REACHED";
  retryAfterSec: number;
}

export function createRateLimiter(opts: {
  windowMs: number;
  maxPerIp: number;
  dailyCap: number;
}) {
  const ipBuckets = new Map<string, number[]>();
  let dayKey = "";
  let dayCount = 0;

  return {
    check(ip: string, now = Date.now()): RateLimitResult | RateLimitBlocked {
      const today = new Date(now).toISOString().slice(0, 10);
      if (today !== dayKey) {
        dayKey = today;
        dayCount = 0;
      }

      if (dayCount >= opts.dailyCap) {
        return { allowed: false, reason: "DAILY_CAP_REACHED", retryAfterSec: 3600 };
      }

      const key = ip || "unknown";
      const cutoff = now - opts.windowMs;
      const history = (ipBuckets.get(key) ?? []).filter((t) => t > cutoff);

      if (history.length >= opts.maxPerIp) {
        const retryMs = Math.max(1000, history[0] + opts.windowMs - now);
        return {
          allowed: false,
          reason: "IP_RATE_LIMITED",
          retryAfterSec: Math.ceil(retryMs / 1000),
        };
      }

      history.push(now);
      ipBuckets.set(key, history);
      dayCount += 1;
      return { allowed: true };
    },
  };
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "local";
}

export function checkDemoPin(
  headers: Headers,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.PUBLIC_DEMO_MODE !== "true") return true;
  const required = env.DEMO_ACCESS_PIN?.trim();
  if (!required) return false;
  const supplied = headers.get("x-demo-pin")?.trim();
  return supplied === required;
}
