import { db } from "./supabase-admin";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_IP = 8;
const MAX_FAILS_PER_NAME = 15;

async function countFails(filter: (q: any) => any): Promise<number> {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const base = db().from("login_attempts").select("id", { count: "exact", head: true })
    .eq("success", false).gte("attempted_at", since);
  const { count } = await filter(base);
  return count ?? 0;
}

/** Temporary lockout derived from recorded failures. Returns seconds to wait, or 0 if allowed. */
export async function lockoutSeconds(ipHash: string, kind: "customer" | "host", first?: string, last?: string): Promise<number> {
  const byIp = await countFails((q) => q.eq("ip_hash", ipHash).eq("kind", kind));
  let locked = byIp >= MAX_FAILS_PER_IP;
  if (!locked && first && last) {
    const byName = await countFails((q) => q.eq("first_name_norm", first).eq("last_name_norm", last));
    locked = byName >= MAX_FAILS_PER_NAME;
  }
  return locked ? Math.ceil(WINDOW_MS / 1000) : 0;
}

export async function recordAttempt(row: {
  kind: "customer" | "host"; success: boolean; failure_reason?: string; ip_hash: string;
  code_hash_prefix?: string; first_name_norm?: string; last_name_norm?: string;
  access_code_id?: string | null; customer_id?: string | null;
}) {
  await db().from("login_attempts").insert(row);
}
