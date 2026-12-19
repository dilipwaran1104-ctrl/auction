"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { TabProps } from "./types";

type Rule = { upTo: string; step: string }; // crore strings
type Cat = { name: string; price: string };

export default function SettingsTab({ s, act }: TabProps) {
  const st = s.settings!;
  const locked = s.status !== "SETUP";
  const [f, setF] = useState({
    name: s.name, season: s.season, purse: String(st.initialPurse), minSquad: String(st.minSquad), maxSquad: String(st.maxSquad),
    overseas: String(st.overseasLimit), timer: String(st.timerSeconds), retention: st.retentionEnabled, rtm: st.rtmEnabled,
    round: String(st.roundNumber), notes: st.roundNotes ?? "",
  });
  const [rules, setRules] = useState<Rule[]>((s.incrementRules as { upTo: number | null; step: number }[]).map((r) => ({ upTo: r.upTo === null ? "" : String(r.upTo), step: String(r.step) })));
  const [cats, setCats] = useState<Cat[]>((st.basePriceCategories as { name: string; basePrice: number }[]).map((c) => ({ name: c.name, price: String(c.basePrice) })));
  const [resetName, setResetName] = useState("");
  const [pw, setPw] = useState("");
  const [delName, setDelName] = useState("");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void act({
      type: "updateSettings",
      data: {
        name: f.name, season: f.season, initialPurse: Math.round(Number(f.purse)), minSquad: Number(f.minSquad), maxSquad: Number(f.maxSquad),
        overseasLimit: Number(f.overseas), timerSeconds: Number(f.timer), retentionEnabled: f.retention, rtmEnabled: f.rtm,
        roundNumber: Number(f.round), roundNotes: f.notes || null,
        incrementRules: rules.map((r) => ({ upTo: r.upTo === "" ? null : Math.round(Number(r.upTo)), step: Math.round(Number(r.step)) })),
        basePriceCategories: cats.filter((c) => c.name).map((c) => ({ name: c.name, basePrice: Math.round(Number(c.price)) })),
      },
    }, "Settings saved");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <form onSubmit={save} className="card space-y-5 p-5">
        <h2 className="display text-xl text-gold">Auction rules</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2"><label className="label">Name</label><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label">Season</label><input className="field" value={f.season} onChange={(e) => setF({ ...f, season: e.target.value })} /></div>
          <div><label className="label">Initial purse (₹) {locked && "· locked"}</label><input className="field" type="number" step="1" disabled={locked} value={f.purse} onChange={(e) => setF({ ...f, purse: e.target.value })} /></div>
          <div><label className="label">Min squad</label><input className="field" type="number" value={f.minSquad} onChange={(e) => setF({ ...f, minSquad: e.target.value })} /></div>
          <div><label className="label">Max squad {locked && "· locked"}</label><input className="field" type="number" disabled={locked} value={f.maxSquad} onChange={(e) => setF({ ...f, maxSquad: e.target.value })} /></div>
          <div><label className="label">Overseas limit {locked && "· locked"}</label><input className="field" type="number" disabled={locked} value={f.overseas} onChange={(e) => setF({ ...f, overseas: e.target.value })} /></div>
          <div><label className="label">Bid timer (s, 0 = off)</label><input className="field" type="number" value={f.timer} onChange={(e) => setF({ ...f, timer: e.target.value })} /></div>
          <div><label className="label">Auction round</label><input className="field" type="number" min="1" value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} /></div>
          <div className="sm:col-span-3"><label className="label">Round notes</label><input className="field" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.retention} onChange={(e) => setF({ ...f, retention: e.target.checked })} /> Retention rules enabled</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.rtm} onChange={(e) => setF({ ...f, rtm: e.target.checked })} /> Right to Match enabled</label>
        </div>
        <p className="text-xs text-muted">Retention and Right to Match are stored as flags only. They do not change the bidding engine until implemented against your season&apos;s official regulations.</p>

        <div>
          <h3 className="label">Bid increments (current bid below → minimum raise, in ₹). Leave the limit blank for the last tier.</h3>
          <div className="space-y-2">
            {rules.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-sm text-muted">Below</span><input className="field !w-28" type="number" step="1" placeholder="∞" value={r.upTo} onChange={(e) => setRules(rules.map((x, j) => j === i ? { ...x, upTo: e.target.value } : x))} />
                <span className="text-sm text-muted">raise by</span><input className="field !w-28" type="number" step="1" value={r.step} onChange={(e) => setRules(rules.map((x, j) => j === i ? { ...x, step: e.target.value } : x))} />
                <button type="button" className="btn btn-ghost !p-1.5" onClick={() => setRules(rules.filter((_, j) => j !== i))} aria-label="Remove tier"><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" onClick={() => setRules([...rules, { upTo: "", step: "" }])}><Plus size={14} /> Add tier</button>
          </div>
        </div>

        <div>
          <h3 className="label">Base price categories (₹)</h3>
          <div className="space-y-2">
            {cats.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className="field !w-48" value={c.name} placeholder="Name" onChange={(e) => setCats(cats.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <input className="field !w-28" type="number" step="1" value={c.price} onChange={(e) => setCats(cats.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
                <button type="button" className="btn btn-ghost !p-1.5" onClick={() => setCats(cats.filter((_, j) => j !== i))} aria-label="Remove category"><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" onClick={() => setCats([...cats, { name: "", price: "" }])}><Plus size={14} /> Add category</button>
          </div>
        </div>
        <button className="btn btn-gold">Save settings</button>
      </form>

      <section className="card space-y-3 border-bad/50 p-5">
        <h2 className="display text-xl text-bad">Danger zone</h2>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input className="field" placeholder={`Type "${s.name}" to confirm`} value={resetName} onChange={(e) => setResetName(e.target.value)} />
          <input className="field" type="password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn btn-bad" disabled={resetName !== s.name || !pw} onClick={async () => { if (await act({ type: "reset", confirmName: resetName, password: pw }, "Auction reset")) { setPw(""); setResetName(""); } }}>Reset auction</button>
        </div>
        <p className="text-xs text-muted">Reset clears all bids, sales, squads and spending and returns every player to Upcoming. The audit log is kept.</p>
        {s.status === "SETUP" && (
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input className="field" placeholder="Type the auction name to delete it" value={delName} onChange={(e) => setDelName(e.target.value)} />
            <button className="btn btn-bad" disabled={delName !== s.name} onClick={async () => { if (await act({ type: "deleteAuction", confirmName: delName })) window.location.href = "/admin"; }}>Delete auction</button>
          </div>
        )}
      </section>
    </div>
  );
}
