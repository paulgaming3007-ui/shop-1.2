import { hmacHex } from "./crypto";
import { env } from "./env";

// 32 symbols, no 0/1/I/O. 16 symbols = 80 bits of entropy, so guessing is infeasible.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateAccessCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = [...bytes].map((b) => ALPHABET[b % 32]); // 256 % 32 === 0, so no modulo bias
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function hashAccessCode(input: string): Promise<string> {
  return hmacHex(env().ACCESS_CODE_PEPPER, normalizeCode(input));
}

export function normalizeName(input: string): string {
  return input.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");
}
