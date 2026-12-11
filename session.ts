import { cookies } from "next/headers";
import { randomToken, sha256Hex } from "./crypto";
import { db } from "./supabase-admin";
import { isSecureSite } from "./env";

type Subject = "customer" | "host";

function cookieName(subject: Subject): string {
  const base = subject === "host" ? "ms_host" : "ms_session";
  return isSecureSite() ? `__Host-${base}` : base; // __Host- requires Secure + Path=/, so only on https
}

export async function createSession(opts: {
  subject: Subject; subjectId: string; accessCodeId?: string | null;
  ipHash: string; userAgent: string | null; ttlSeconds: number;
}): Promise<string> {
  const jar = await cookies();
  // Session fixation defence: always mint a brand-new token and discard any previous one.
  const old = jar.get(cookieName(opts.subject))?.value;
  if (old) await revokeByToken(old);

  const token = randomToken(32);
  const expires = new Date(Date.now() + opts.ttlSeconds * 1000);
  const { data, error } = await db().from("sessions").insert({
    token_hash: await sha256Hex(token),
    subject_type: opts.subject,
    customer_id: opts.subject === "customer" ? opts.subjectId : null,
    host_id: opts.subject === "host" ? opts.subjectId : null,
    access_code_id: opts.accessCodeId ?? null,
    expires_at: expires.toISOString(),
    ip_hash: opts.ipHash,
    user_agent: opts.userAgent?.slice(0, 300) ?? null,
  }).select("id").single();
  if (error || !data) throw new Error("session_create_failed");

  jar.set(cookieName(opts.subject), token, {
    httpOnly: true, secure: isSecureSite(), sameSite: "lax", path: "/", expires,
  });
  return data.id;
}

async function revokeByToken(token: string) {
  await db().from("sessions").update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", await sha256Hex(token)).is("revoked_at", null);
}

export async function destroySession(subject: Subject) {
  const jar = await cookies();
  const token = jar.get(cookieName(subject))?.value;
  if (token) await revokeByToken(token);
  jar.delete(cookieName(subject));
}

async function loadSession(subject: Subject) {
  const jar = await cookies();
  const token = jar.get(cookieName(subject))?.value;
  if (!token) return null;
  const { data } = await db().from("sessions")
    .select("id, customer_id, host_id, expires_at, last_seen_at")
    .eq("token_hash", await sha256Hex(token)).eq("subject_type", subject)
    .is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.last_seen_at).getTime() > 60_000) {
    await db().from("sessions").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  }
  return data;
}

/** Authoritative server-side check. Returns null when not logged in (or blocked). */
export async function getCustomer() {
  const s = await loadSession("customer");
  if (!s?.customer_id) return null;
  const { data } = await db().from("customers")
    .select("id, first_name, last_name, rank, is_blocked").eq("id", s.customer_id).single();
  if (!data || data.is_blocked) return null;
  return { ...data, sessionId: s.id as string };
}

export async function getHost() {
  const s = await loadSession("host");
  if (!s?.host_id) return null;
  const { data } = await db().from("host_accounts")
    .select("id, email, display_name, is_active").eq("id", s.host_id).single();
  if (!data || !data.is_active) return null;
  return { ...data, sessionId: s.id as string };
}
