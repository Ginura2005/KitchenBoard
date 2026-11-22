import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { VercelRequest } from "@vercel/node";

type Bucket =
  | "recipes_write"
  | "votes"
  | "saves"
  | "upload"
  | "seed"
  | "me"
  | "recipes_read"
  | "newsletter";

const LIMITS: Record<
  Bucket,
  { requests: number; window: `${number} s` | `${number} m` | `${number} h` }
> = {
  recipes_write: { requests: 30, window: "1 m" },
  votes: { requests: 30, window: "1 m" },
  saves: { requests: 30, window: "1 m" },
  upload: { requests: 10, window: "1 m" },
  seed: { requests: 2, window: "1 h" },
  me: { requests: 60, window: "1 m" },
  recipes_read: { requests: 60, window: "1 m" },
  newsletter: { requests: 20, window: "1 m" },
};

let redis: Redis | null | undefined;
const limiters = new Map<Bucket, Ratelimit>();

function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    redis = null;
    return null;
  }
  redis = new Redis({ url, token });
  return redis;
}

function getLimiter(bucket: Bucket): Ratelimit | null {
  const client = getRedis();
  if (!client) return null;
  let limiter = limiters.get(bucket);
  if (!limiter) {
    const cfg = LIMITS[bucket];
    limiter = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(cfg.requests, cfg.window),
      prefix: `kb:${bucket}`,
    });
    limiters.set(bucket, limiter);
  }
  return limiter;
}

export function clientIp(req: VercelRequest): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  if (Array.isArray(fwd) && fwd[0]) return fwd[0].split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

export async function enforceRateLimit(
  req: VercelRequest,
  bucket: Bucket,
  identity?: string,
): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const limiter = getLimiter(bucket);
  if (!limiter) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[ratelimit] Upstash not configured — fail open");
    }
    return { ok: true };
  }
  const key = identity || clientIp(req);
  const result = await limiter.limit(`${bucket}:${key}`);
  if (result.success) return { ok: true };
  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return { ok: false, retryAfter };
}

/** Throws 429 error when limited. */
export async function assertRateLimit(
  req: VercelRequest,
  bucket: Bucket,
  identity?: string,
): Promise<void> {
  const limited = await enforceRateLimit(req, bucket, identity);
  if (limited.ok === false) {
    throw rateLimitError(limited.retryAfter);
  }
}

export function rateLimitError(retryAfter: number): Error {
  return Object.assign(new Error("Too many requests — slow down"), {
    statusCode: 429,
    retryAfter,
  });
}
