"use client";
import { useState } from "react";

export default function CreateAuctionForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const r = await fetch("/api/admin/auctions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: f.get("name"),
        season: f.get("season"),
        initialPurse: Number(f.get("purse")),
        bidIncrement: Number(f.get("increment")),
        minSquad: Number(f.get("minSquad")),
        maxSquad: Number(f.get("maxSquad")),
        overseasLimit: Number(f.get("overseas")),
        timerSeconds: Number(f.get("timer")),
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) window.location.href = `/admin/${j.id}`;
    else { setError(j.error ?? "Could not create auction"); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
      <div className="sm:col-span-2"><label className="label">Auction name</label><input name="name" className="field" required placeholder="e.g. Premier League Player Auction" /></div>
      <div><label className="label">Season</label><input name="season" className="field" required placeholder="e.g. VPL Season 4" /></div>
      <div><label className="label">Initial purse per team (₹)</label><input name="purse" type="number" step="1" min="1" className="field" required placeholder="enter per season rules" /></div>
      <div><label className="label">Bid increment (₹)</label><input name="increment" type="number" step="1" min="1" className="field" required placeholder="min raise per bid" /></div>
      <div><label className="label">Min squad size</label><input name="minSquad" type="number" min="1" className="field" required defaultValue={18} /></div>
      <div><label className="label">Max squad size</label><input name="maxSquad" type="number" min="1" className="field" required defaultValue={25} /></div>
      <div><label className="label">Overseas limit</label><input name="overseas" type="number" min="0" className="field" required defaultValue={8} /></div>
      <div><label className="label">Bid timer (seconds, 0 = off)</label><input name="timer" type="number" min="0" className="field" required defaultValue={0} /></div>
      <div className="flex items-end"><button className="btn btn-gold w-full" disabled={busy}>{busy ? "Creating…" : "Create auction"}</button></div>
      {error && <p className="sm:col-span-3 text-sm text-bad" role="alert">{error}</p>}
    </form>
  );
}
