import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/session";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCustomer()) redirect("/shop");
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="space-y-6">
        <h1 className="text-center text-2xl font-light tracking-wide">Mason Shop</h1>
        <LoginForm endpoint="/api/auth/login" fields="customer" />
      </div>
    </main>
  );
}
