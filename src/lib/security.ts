import { createHash, timingSafeEqual } from "node:crypto";

const RASTER_IMAGE_DATA_URL_RE =
  /^data:image\/(?:jpeg|jpg|png|webp|avif);base64,[A-Za-z0-9+/=\s]+$/i;

/**
 * Strictly validates optional base64 raster image data URLs (JPEG/PNG/WebP/AVIF).
 * Explicitly blocks SVG data URLs (`data:image/svg+xml`) to prevent embedded script XSS.
 */
export function isValidRasterImageDataUrl(
  val: unknown,
  maxLength = 1_500_000
): boolean {
  if (val == null || val === "") return true;
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.length > maxLength) return false;
  return RASTER_IMAGE_DATA_URL_RE.test(trimmed);
}

/**
 * Constant-time string comparison via SHA-256 digests so variable lengths never leak timing.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 2000;

/**
 * Lightweight sliding-window in-memory rate limiter for public & token API endpoints.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  // Periodic pruning when map grows large
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [k, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= nowMs) {
        rateBuckets.delete(k);
      }
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    rateBuckets.set(key, { count: 1, resetAt: nowMs + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
  };
}

export function resetRateLimitStore(): void {
  rateBuckets.clear();
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
