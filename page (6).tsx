import { redirect } from "next/navigation";
import { getHost } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HostHome() {
  const host = await getHost();
  if (!host) redirect("/host/login");
  return (
    <main className="p-8">
      <p>Host-Bereich: {host.display_name}</p>
      <form action="/api/host/auth/logout" method="post" className="mt-4">
        <button className="rounded-lg border border-white/20 px-4 py-2">Abmelden</button>
      </form>
    </main>
  );
}
