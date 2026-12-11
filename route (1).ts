import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/supabase-admin";
import { hashAccessCode, normalizeName } from "@/lib/access-codes";
import { clientIpHash, isSameOrigin } from "@/lib/request";
import { lockoutSeconds, recordAttempt } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";

const Body = z.object({
  code: z.string().min(8).max(64),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
});

const GENERIC = { ok: false, error: "Die Zugangsdaten sind ungültig." }; // identical for every failure cause

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ ok: false, error: "Ungültige Anfrage." }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json(GENERIC, { status: 400 });

  const { code, firstName, lastName } = parsed.data;
  const first = normalizeName(firstName);
  const last = normalizeName(lastName);
  const ipHash = await clientIpHash(req);

  const wait = await lockoutSeconds(ipHash, "customer", first, last);
  if (wait > 0) {
    return NextResponse.json({ ok: false, error: "Zu viele Versuche. Bitte später erneut versuchen." },
      { status: 429, headers: { "Retry-After": String(wait) } });
  }

  const codeHash = await hashAccessCode(code);
  const base = { kind: "customer" as const, ip_hash: ipHash, code_hash_prefix: codeHash.slice(0, 8),
    first_name_norm: first, last_name_norm: last };
  const fail = async (reason: string, extra: { access_code_id?: string; customer_id?: string } = {}) => {
    await recordAttempt({ ...base, success: false, failure_reason: reason, ...extra });
    return NextResponse.json(GENERIC, { status: 401 });
  };

  const sb = db();
  const { data: ac } = await sb.from("access_codes").select("*").eq("code_hash", codeHash).maybeSingle();
  if (!ac) return fail("unknown_code");
  if (!ac.is_active) return fail("inactive", { access_code_id: ac.id });
  if (ac.expires_at && new Date(ac.expires_at) <= new Date()) return fail("expired", { access_code_id: ac.id });
  if (ac.max_uses !== null && ac.use_count >= ac.max_uses) return fail("max_uses", { access_code_id: ac.id });
  if (ac.restricted_first_norm && (ac.restricted_first_norm !== first || ac.restricted_last_norm !== last)) {
    return fail("name_mismatch", { access_code_id: ac.id });
  }

  // Find or create the customer.
  let customer;
  if (ac.customer_id) {
    const { data } = await sb.from("customers").select("*").eq("id", ac.customer_id).single();
    if (!data || data.first_name_norm !== first || data.last_name_norm !== last) {
      return fail("customer_mismatch", { access_code_id: ac.id });
    }
    customer = data;
  } else {
    const { data: existing } = await sb.from("customers").select("*")
      .eq("first_name_norm", first).eq("last_name_norm", last).maybeSingle();
    if (existing) customer = existing;
    else {
      const { data: created, error } = await sb.from("customers").insert({
        first_name: firstName, last_name: lastName, first_name_norm: first, last_name_norm: last,
      }).select("*").single();
      if (error || !created) return fail("customer_create_failed", { access_code_id: ac.id });
      customer = created;
      await sb.from("customer_activity").insert({ customer_id: created.id, kind: "register" });
    }
  }
  if (customer.is_blocked) return fail("blocked", { access_code_id: ac.id, customer_id: customer.id });

  // Atomic use-count increment: protects max_uses against simultaneous logins.
  const { data: consumed } = await sb.rpc("consume_access_code", { p_code_id: ac.id });
  if (!consumed) return fail("max_uses", { access_code_id: ac.id, customer_id: customer.id });

  const { data: settings } = await sb.from("shop_settings").select("session_days").single();
  const sessionId = await createSession({
    subject: "customer", subjectId: customer.id, accessCodeId: ac.id, ipHash,
    userAgent: req.headers.get("user-agent"), ttlSeconds: (settings?.session_days ?? 30) * 86400,
  });

  await sb.from("customers").update({ last_login_at: new Date().toISOString() }).eq("id", customer.id);
  await recordAttempt({ ...base, success: true, access_code_id: ac.id, customer_id: customer.id });
  await sb.from("customer_activity").insert({ customer_id: customer.id, session_id: sessionId, kind: "login" });

  return NextResponse.json({ ok: true, redirect: "/shop" });
}
