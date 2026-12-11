"use client";
import { useState } from "react";

export default function LoginForm({ endpoint, fields }: { endpoint: string; fields: "customer" | "host" }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const json = await res.json().catch(() => ({ ok: false, error: "Unerwarteter Fehler." }));
    if (json.ok) { window.location.href = json.redirect; return; }
    setError(json.error ?? "Anmeldung fehlgeschlagen."); setBusy(false);
  }

  const input = "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 outline-none backdrop-blur focus:border-champagne";
  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
      {fields === "customer" ? (
        <>
          <input name="code" placeholder="Zugangscode" autoComplete="off" autoCapitalize="characters" required className={input} />
          <input name="firstName" placeholder="Vorname" autoComplete="given-name" required className={input} />
          <input name="lastName" placeholder="Nachname" autoComplete="family-name" required className={input} />
        </>
      ) : (
        <>
          <input name="email" type="email" placeholder="E-Mail" autoComplete="username" required className={input} />
          <input name="password" type="password" placeholder="Passwort" autoComplete="current-password" required className={input} />
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-champagne px-4 py-3 font-medium text-ink disabled:opacity-60">
        {busy ? "Wird geprüft…" : "Anmelden"}
      </button>
    </form>
  );
}
