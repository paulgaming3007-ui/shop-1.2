import { redirect } from "next/navigation";
import { getHost } from "@/lib/session";
import LoginForm from "@/app/login/LoginForm";

export const dynamic = "force-dynamic";

export default async function HostLoginPage() {
  if (await getHost()) redirect("/host");
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="space-y-6">
        <h1 className="text-center text-2xl font-light tracking-wide">Host</h1>
        <LoginForm endpoint="/api/host/auth/login" fields="host" />
      </div>
    </main>
  );
}
