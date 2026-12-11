import { NextResponse } from "next/server";
import { db } from "@/lib/supabase-admin";
import { getCustomer, destroySession } from "@/lib/session";
import { isSameOrigin } from "@/lib/request";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const customer = await getCustomer();
  if (customer) {
    await db().from("customer_activity").insert({ customer_id: customer.id, session_id: customer.sessionId, kind: "logout" });
  }
  await destroySession("customer");
  return NextResponse.redirect(new URL("/login", env().NEXT_PUBLIC_SITE_URL), 303);
}
