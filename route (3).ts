import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/supabase-admin";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { clientIpHash, isSameOrigin } from "@/lib/request";
import { lockoutSeconds, recordAttempt } from "@/lib/rate-limit";
import { createSession } from "@/lib/session";

const Body = z.object({ email: z.string().trim().email().max(200), password: z.string().min(1).max(200) });
const GENERIC = { ok: false, error: "E-Mail oder Passwort ist falsch." };
const HOST_SESSION_SECONDS = 12 * 3600;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ ok: false, error: "Ungültige Anfrage." }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json(GENERIC, { status: 400 });

  const ipHash = await clientIpHash(req);
  const wait = await lockoutSeconds(ipHash, "host");
  if (wait > 0) {
    return NextResponse.json({ ok: false, error: "Zu viele Versuche. Bitte später erneut versuchen." },
      { status: 429, headers: { "Retry-After": String(wait) } });
  }

  const { data: host } = await db().from("host_accounts").select("*").eq("email", parsed.data.email).maybeSingle();
  // Always run a password hash so response time does not reveal whether the email exists.
  const ok = host
    ? await verifyPassword(parsed.data.password, host.password_hash)
    : (await hashPassword(parsed.data.password), false);

  if (!host || !host.is_active || !ok) {
    await recordAttempt({ kind: "host", success: false, failure_reason: "bad_credentials", ip_hash: ipHash });
    return NextResponse.json(GENERIC, { status: 401 });
  }

  await createSession({ subject: "host", subjectId: host.id, ipHash, userAgent: req.headers.get("user-agent"),
    ttlSeconds: HOST_SESSION_SECONDS });
  await recordAttempt({ kind: "host", success: true, ip_hash: ipHash });
  return NextResponse.json({ ok: true, redirect: "/host" });
}
