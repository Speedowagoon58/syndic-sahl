import { createHmac } from "node:crypto";
import { timingSafeStringEqual } from "./security";

export type PhotoKind = "expense" | "ticket" | "proof";

const HOUR = 3600;
const LINK_HOURS = 12;

function sign(kind: PhotoKind, id: string, expires: number): string | null {
  const secret = process.env.CLERK_SECRET_KEY || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!secret) return null;
  const key = createHmac("sha256", secret).update("syndicsahl/photo-links/v1").digest();
  return createHmac("sha256", key).update(`${kind}\n${id}\n${expires}`).digest("base64url");
}

export function isPhotoKind(value: string): value is PhotoKind {
  return value === "expense" || value === "ticket" || value === "proof";
}

/**
 * Link to a stored photo. Photos are up to 1.5 MB each, so lists carry links instead of the
 * images: otherwise a few dozen receipts exceed the hosting limit on response size and the
 * whole workspace stops loading. The signature lets the mobile app show the photo in a plain
 * image view; it covers one photo and expires. Expiry is rounded so browsers can reuse the link.
 */
export function photoLink(origin: string, kind: PhotoKind, id: string, nowMs = Date.now()): string {
  const url = new URL(`/api/photo/${kind}/${encodeURIComponent(id)}`, origin);
  const expires = (Math.floor(nowMs / 1000 / HOUR) + LINK_HOURS + 1) * HOUR;
  const signature = sign(kind, id, expires);
  if (signature) {
    url.searchParams.set("e", String(expires));
    url.searchParams.set("s", signature);
  }
  return url.href;
}

export function isValidPhotoSignature(
  kind: PhotoKind,
  id: string,
  params: URLSearchParams,
  nowMs = Date.now()
): boolean {
  const expires = Number(params.get("e"));
  const given = params.get("s");
  if (!given || !Number.isSafeInteger(expires) || expires * 1000 < nowMs) return false;
  const expected = sign(kind, id, expires);
  return Boolean(expected && timingSafeStringEqual(given, expected));
}

export function decodeImageDataUrl(value: string): { type: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const match = /^data:(image\/[a-z0-9.+-]+)(?:;charset=[^;,]+|;utf8)?(;base64)?,/i.exec(value);
  if (!match) return null;
  const data = value.slice(match[0].length);
  try {
    const bytes = match[2] ? Buffer.from(data, "base64") : Buffer.from(decodeURIComponent(data), "utf8");
    return { type: match[1].toLowerCase(), bytes: new Uint8Array(bytes) };
  } catch {
    return null;
  }
}
