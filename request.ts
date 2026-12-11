import { hmacHex } from "./crypto";
import { env } from "./env";

export async function clientIpHash(req: Request): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  return hmacHex(env().SESSION_SECRET, `ip:${ip}`); // raw IPs are never stored
}

/** CSRF defence in addition to SameSite cookies: state-changing requests must come from our own origin. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(env().NEXT_PUBLIC_SITE_URL).origin;
  } catch {
    return false;
  }
}
