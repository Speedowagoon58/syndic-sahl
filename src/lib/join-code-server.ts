import { randomInt } from "node:crypto";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH } from "./join-code";

export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

/**
 * Sets a new join code on the building (replacing any old one when `replace`),
 * retrying on the rare unique-index collision. Returns the code now stored.
 */
export async function ensureJoinCode(
  sql: NeonQueryFunction<false, false>,
  buildingId: string,
  replace = false
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateJoinCode();
    try {
      const rows = replace
        ? await sql`update syndic_buildings set join_code = ${code} where id = ${buildingId} returning join_code`
        : await sql`update syndic_buildings set join_code = coalesce(join_code, ${code}) where id = ${buildingId} returning join_code`;
      return String(rows[0]?.join_code ?? "");
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
  return "";
}
