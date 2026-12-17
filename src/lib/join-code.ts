// Shared by server and browser: no Node-only imports here.
// No 0/O, 1/I/L: codes are read aloud and typed from WhatsApp messages.
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 8;

/** Accepts "abcd-efgh", " ABCD EFGH " etc. Returns null when it can't be a code. */
export function normalizeJoinCode(input: unknown): string | null {
  const code = String(input ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== JOIN_CODE_LENGTH) return null;
  for (const ch of code) if (!JOIN_CODE_ALPHABET.includes(ch)) return null;
  return code;
}

/** "ABCDEFGH" -> "ABCD-EFGH" for display. */
export function formatJoinCode(code: string): string {
  return code.length === JOIN_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
