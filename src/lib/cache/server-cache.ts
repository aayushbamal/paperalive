import fs from "node:fs";
import path from "node:path";

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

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
