import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import {
  createRateLimiter,
  type RateLimitBlocked,
  type RateLimitResult,
} from "@/lib/security/rate-limit";

export interface DistributedLimiterOptions {
  prefix: string;
  windowSec: number;
  maxPerIp: number;
  dailyCap: number;
  env?: NodeJS.ProcessEnv;
}

/**
 * Uses Upstash Redis sliding window in serverless deployments when configured,
 * falling back seamlessly to in-memory limiting locally when Upstash env vars are unset.
 */
export function createDistributedRateLimiter(opts: DistributedLimiterOptions) {
  const env = opts.env ?? process.env;
  const fallback = createRateLimiter({
    windowMs: opts.windowSec * 1000,
    maxPerIp: opts.maxPerIp,
    dailyCap: opts.dailyCap,
  });

  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    return {
      backend: "memory" as const,
      async check(ip: string): Promise<RateLimitResult | RateLimitBlocked> {
        return fallback.check(ip);
      },
    };
  }

  const redis = new Redis({ url, token });
  const ipLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(opts.maxPerIp, `${opts.windowSec} s`),
    prefix: `pa:${opts.prefix}:ip`,
  });
  const dailyLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(opts.dailyCap, "1 d"),
    prefix: `pa:${opts.prefix}:day`,
  });

  return {
    backend: "upstash" as const,
    async check(ip: string): Promise<RateLimitResult | RateLimitBlocked> {
      try {
        const dayKey = new Date().toISOString().slice(0, 10);
        const [ipRes, dayRes] = await Promise.all([
          ipLimiter.limit(ip || "unknown"),
          dailyLimiter.limit(dayKey),
        ]);
        if (!dayRes.success) {
          const retryAfterSec = Math.max(1, Math.ceil((dayRes.reset - Date.now()) / 1000));
          return { allowed: false, reason: "DAILY_CAP_REACHED", retryAfterSec };
        }
        if (!ipRes.success) {
          const retryAfterSec = Math.max(1, Math.ceil((ipRes.reset - Date.now()) / 1000));
          return { allowed: false, reason: "IP_RATE_LIMITED", retryAfterSec };
        }
        return { allowed: true };
      } catch {
        // Fail safely to local limiter if Redis is transiently unreachable
        return fallback.check(ip);
      }
    },
  };
}

export function isUpstashConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );
}
