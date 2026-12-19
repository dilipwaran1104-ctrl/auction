"use client";
import { useState } from "react";
import { Lock } from "lucide-react";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: f.get("username"), password: f.get("password") }),
    });
    if (r.ok) window.location.href = "/admin";
    else {
      setError((await r.json().catch(() => ({}))).error ?? "Login failed");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm p-7 space-y-4">
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-gold/15 text-gold"><Lock size={22} /></div>
          <h1 className="display text-2xl font-semibold text-gold">AUCTION CONTROL</h1>
          <p className="text-sm text-muted">Administrator sign in</p>
        </div>
        <div><label className="label" htmlFor="u">Username</label><input id="u" name="username" className="field" autoComplete="username" required /></div>
        <div><label className="label" htmlFor="p">Password</label><input id="p" name="password" type="password" className="field" autoComplete="current-password" required /></div>
        {error && <p className="text-sm text-bad" role="alert">{error}</p>}
        <button className="btn btn-gold w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
