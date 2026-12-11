import { NextResponse } from "next/server";
import { destroySession } from "@/lib/session";
import { isSameOrigin } from "@/lib/request";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  await destroySession("host");
  return NextResponse.redirect(new URL("/host/login", env().NEXT_PUBLIC_SITE_URL), 303);
}
