"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { TabProps } from "./types";

const EXPORTS = [
  ["purchased", "Purchased players"], ["squads", "Team squads"], ["purse", "Remaining purse / spend"],
  ["unsold", "Unsold players"], ["history", "Full history"], ["all", "Everything (multi-sheet)"],
] as const;

export default function HistoryTab({ s }: TabProps) {
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const cats = useMemo(() => [...new Set(s.lots.map((l) => l.player.category).filter(Boolean))] as string[], [s.lots]);

  const rows = s.lots.filter((l) => !l.retained && (l.status === "SOLD" || l.status === "UNSOLD")
    && (!team || l.soldTeamId === team) && (!status || l.status === status) && (!cat || l.player.category === cat)
    && (!q || l.player.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <input className="field !w-56" placeholder="Player…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="field !w-48" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">All teams</option>{s.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <select className="field !w-36" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All status</option><option value="SOLD">Sold</option><option value="UNSOLD">Unsold</option></select>
          <select className="field !w-40" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-muted"><tr>{["Player", "Category", "Base", "Final", "Team", "Bids", "Status", "Time"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((l) => {
                const t = s.teams.find((x) => x.id === l.soldTeamId);
                return (
                  <tr key={l.id} className="border-t border-line/60">
                    <td className="px-3 py-2 font-semibold">{l.player.name}</td>
                    <td className="px-3 py-2">{l.player.category ?? "—"}</td>
                    <td className="px-3 py-2">{formatMoney(l.player.basePrice)}</td>
                    <td className="px-3 py-2 font-bold text-gold">{formatMoney(l.finalPrice)}</td>
                    <td className="px-3 py-2" style={{ color: t?.color }}>{t?.name ?? "—"}</td>
                    <td className="px-3 py-2">{l.bidCount}</td>
                    <td className="px-3 py-2"><span className={l.status === "SOLD" ? "text-ok" : "text-bad"}>{l.status}</span></td>
                    <td className="px-3 py-2 text-muted">{l.decidedAt ? new Date(l.decidedAt).toLocaleString() : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-6 text-center text-muted">No completed players match.</p>}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="display mb-2 text-lg text-gold">Excel exports</h3>
          <div className="grid gap-2">{EXPORTS.map(([k, l]) => <a key={k} className="btn btn-ghost justify-start" href={`/api/admin/auctions/${s.id}/export?kind=${k}`}><Download size={14} /> {l}</a>)}</div>
        </div>
        <div className="card p-4">
          <h3 className="display mb-2 text-lg text-gold">Audit log (latest 100)</h3>
          <ul className="max-h-[420px] space-y-1 overflow-auto text-xs">
            {s.events.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 border-b border-line/40 py-1">
                <span><b className="text-white">#{e.seq}</b> {e.type}{typeof e.payload.player === "string" ? ` · ${e.payload.player}` : ""}{typeof e.payload.amount === "number" ? ` · ${formatMoney(e.payload.amount)}` : ""}{typeof e.payload.price === "number" ? ` · ${formatMoney(e.payload.price)}` : ""}</span>
                <span className="shrink-0 text-muted">{e.actor} · {new Date(e.createdAt).toLocaleTimeString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
