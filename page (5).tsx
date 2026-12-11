import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Shop() {
  const customer = await getCustomer();
  if (!customer) redirect("/login");
  return (
    <main className="p-8">
      <p>Willkommen, {customer.first_name} {customer.last_name} ({customer.rank}).</p>
      <form action="/api/auth/logout" method="post" className="mt-4">
        <button className="rounded-lg border border-white/20 px-4 py-2">Abmelden</button>
      </form>
    </main>
  );
}
