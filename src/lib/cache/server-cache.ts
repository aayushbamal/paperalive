import fs from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const REDIS_CACHE_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

function getOptionalRedis(env: NodeJS.ProcessEnv = process.env): Redis | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export async function readCachedJsonDistributed<T>(
  hash: string,
  root = getDefaultCacheRoot(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<T | null> {
  if (!isValidSha256Hex(hash)) return null;
  const redis = getOptionalRedis(env);
  if (redis) {
    try {
      const hit = await redis.get<T>(`pa:spec:${hash}`);
      if (hit !== null && hit !== undefined) return hit;
    } catch {
      // Fall back to disk cache when Redis is unreachable
    }
  }
  return readCachedJson<T>(hash, root);
}

export async function writeCachedJsonDistributed(
  hash: string,
  data: unknown,
  root = getDefaultCacheRoot(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!isValidSha256Hex(hash)) return;
  const redis = getOptionalRedis(env);
  if (redis) {
    try {
      await redis.set(`pa:spec:${hash}`, data, { ex: REDIS_CACHE_TTL_SEC });
    } catch {
      // Best-effort distributed write
    }
  }
  writeCachedJson(hash, data, root);
}

export function isValidSha256Hex(value: string): boolean {
  return SHA256_HEX_RE.test(value);
}

export function resolveSafeCachePath(
  cacheRoot: string,
  bucket: "specs" | "audio",
  hash: string,
  ext: ".json" | ".mp3",
): string {
  if (!isValidSha256Hex(hash)) {
    throw new Error("Invalid cache key hash");
  }
  const safeRoot = path.resolve(cacheRoot);
  const bucketDir = path.join(safeRoot, bucket);
  const candidate = path.resolve(bucketDir, `${hash}${ext}`);
  if (!candidate.startsWith(bucketDir + path.sep)) {
    throw new Error("Cache path traversal blocked");
  }
  return candidate;
}

export function getDefaultCacheRoot(): string {
  return path.join(process.cwd(), ".cache");
}

export function readCachedJson<T>(hash: string, root = getDefaultCacheRoot()): T | null {
  try {
    const file = resolveSafeCachePath(root, "specs", hash, ".json");
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export function writeCachedJson(hash: string, data: unknown, root = getDefaultCacheRoot()): void {
  try {
    const file = resolveSafeCachePath(root, "specs", hash, ".json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data), "utf8");
  } catch {
    // Best-effort cache on ephemeral/read-only filesystems
  }
}

export function readCachedAudio(hash: string, root = getDefaultCacheRoot()): Buffer | null {
  try {
    const file = resolveSafeCachePath(root, "audio", hash, ".mp3");
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file);
  } catch {
    return null;
  }
}

export function writeCachedAudio(hash: string, audio: Buffer, root = getDefaultCacheRoot()): void {
  try {
    const file = resolveSafeCachePath(root, "audio", hash, ".mp3");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, audio);
  } catch {
    // Best-effort cache
  }
}
