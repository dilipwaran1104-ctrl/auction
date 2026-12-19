"use client";
import { useRef, useState } from "react";
import { Plus, Upload, Pencil, Trash2, FileSpreadsheet, Camera } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { uploadImage } from "@/lib/client";
import { ROLES, roleLabel, type Lot, type TabProps } from "./types";

type FormState = {
  name: string; nationality: string; age: string; role: string; battingStyle: string; bowlingStyle: string;
  basePriceCr: string; category: string; isOverseas: boolean; photoUrl: string;
};
const empty: FormState = { name: "", nationality: "India", age: "", role: "", battingStyle: "", bowlingStyle: "", basePriceCr: "", category: "", isOverseas: false, photoUrl: "" };

export default function PlayersTab({ s, act, flash }: TabProps) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [f, setF] = useState<FormState>(empty);
  const [filter, setFilter] = useState("");
  const [statusF, setStatusF] = useState("");
  const [busy, setBusy] = useState(false);
  const cats = (s.settings?.basePriceCategories ?? []) as { name: string; basePrice: number }[];

  const open = (l?: Lot) => {
    if (!l) { setF(empty); setEditing("new"); return; }
    const p = l.player;
    setF({ name: p.name, nationality: p.nationality, age: p.age?.toString() ?? "", role: p.role ?? "", battingStyle: p.battingStyle ?? "", bowlingStyle: p.bowlingStyle ?? "", basePriceCr: String(p.basePrice), category: p.category ?? "", isOverseas: p.isOverseas, photoUrl: p.photoUrl ?? "" });
    setEditing(l.id);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const data = {
      name: f.name, nationality: f.nationality, age: f.age ? Number(f.age) : null, role: f.role || null,
      battingStyle: f.battingStyle || null, bowlingStyle: f.bowlingStyle || null,
      basePrice: Math.round(Number(f.basePriceCr)), category: f.category || null, isOverseas: f.isOverseas, photoUrl: f.photoUrl || null,
    };
    const lot = s.lots.find((l) => l.id === editing);
    const ok = lot
      ? await act({ type: "updatePlayer", playerId: lot.player.id, data }, "Player updated")
      : await act({ type: "addPlayer", data }, "Player added");
    setBusy(false);
    if (ok) setEditing(null);
  }

  const rows = s.lots.filter((l) => (!filter || l.player.name.toLowerCase().includes(filter.toLowerCase())) && (!statusF || l.status === statusF));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className="field !w-64" placeholder="Search players…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select className="field !w-40" value={statusF} onChange={(e) => setStatusF(e.target.value)}>
          <option value="">All statuses</option>
          <option value="UPCOMING">Upcoming</option><option value="IN_AUCTION">In auction</option><option value="SOLD">Sold</option><option value="UNSOLD">Unsold</option>
        </select>
        <span className="text-sm text-muted">{rows.length} of {s.lots.length}</span>
        <div className="ml-auto flex gap-2">
          <a className="btn btn-ghost" href={`/api/admin/auctions/${s.id}/import`}><FileSpreadsheet size={15} /> Template</a>
          <ImportButton auctionId={s.id} flash={flash} />
          <button className="btn btn-gold" onClick={() => open()}><Plus size={15} /> Add player</button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-muted"><tr>
            {["#", "Player", "Role", "Nationality", "Category", "Base", "Status", "Team / Price", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((l) => {
              const t = s.teams.find((x) => x.id === l.soldTeamId);
              const editable = l.status === "UPCOMING";
              return (
                <tr key={l.id} className="border-t border-line/60">
                  <td className="px-3 py-2 text-muted">{l.lotNumber}</td>
                  <td className="px-3 py-2"><div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.player.photoUrl ? <img src={l.player.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-panel2 text-xs text-muted">{l.player.name[0]}</span>}
                    <span className="font-semibold">{l.player.name}</span>{l.player.isOverseas && <span title="Overseas">✈</span>}</div></td>
                  <td className="px-3 py-2">{roleLabel(l.player.role) || "—"}</td>
                  <td className="px-3 py-2">{l.player.nationality}</td>
                  <td className="px-3 py-2">{l.player.category ?? "—"}</td>
                  <td className="px-3 py-2 font-semibold text-gold">{formatMoney(l.player.basePrice)}</td>
                  <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-xs font-bold ${l.status === "SOLD" ? "bg-ok/20 text-ok" : l.status === "UNSOLD" ? "bg-bad/20 text-bad" : l.status === "IN_AUCTION" ? "bg-gold/20 text-gold" : "bg-panel2 text-muted"}`}>{l.retained ? "RETAINED" : l.status.replace("_", " ")}</span></td>
                  <td className="px-3 py-2">{t ? <span style={{ color: t.color }}>{t.name} · {formatMoney(l.finalPrice)}</span> : "—"}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {l.status === "SOLD" && !l.retained && <button className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => { if (confirm(`Make ${l.player.name} UNSOLD? ${t?.name ?? "The team"} gets ${formatMoney(l.finalPrice)} back and the squad slot is freed.`)) void act({ type: "revertSale", lotId: l.id }, "Player is now UNSOLD"); }}>Make unsold</button>}{" "}
                    <button className="btn btn-ghost !p-1.5" disabled={!editable} onClick={() => open(l)} aria-label="Edit"><Pencil size={14} /></button>{" "}
                    <button className="btn btn-ghost !p-1.5" disabled={!editable} onClick={() => { if (confirm(`Delete ${l.player.name}?`)) void act({ type: "deletePlayer", playerId: l.player.id }, "Player deleted"); }} aria-label="Delete"><Trash2 size={14} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-muted">No players. Add one or import a spreadsheet.</p>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4" onClick={() => setEditing(null)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="card max-h-[92vh] w-full max-w-2xl space-y-4 overflow-auto p-6">
            <h3 className="display text-2xl text-gold">{editing === "new" ? "Add player" : "Edit player"}</h3>
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.photoUrl ? <img src={f.photoUrl} alt="" className="h-24 w-20 rounded-lg object-cover border border-line" /> : <div className="grid h-24 w-20 place-items-center rounded-lg border border-dashed border-line text-muted"><Camera /></div>}
              <label className="btn btn-ghost cursor-pointer"><Upload size={15} /> Upload photo
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
                  const file = e.target.files?.[0]; if (!file) return;
                  try { setF({ ...f, photoUrl: await uploadImage(file) }); } catch (err) { flash((err as Error).message, "err"); }
                }} />
              </label>
              {f.photoUrl && <button type="button" className="text-sm text-muted underline" onClick={() => setF({ ...f, photoUrl: "" })}>Remove</button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Name</label><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div><label className="label">Nationality</label><input className="field" required value={f.nationality} onChange={(e) => setF({ ...f, nationality: e.target.value, isOverseas: e.target.value.trim().toLowerCase() !== "india" })} /></div>
              <div><label className="label">Role</label><select className="field" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="">— None —</option>{ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select></div>
              <div><label className="label">Age</label><input className="field" type="number" min="14" max="60" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} /></div>
              <div><label className="label">Batting style</label><input className="field" value={f.battingStyle} onChange={(e) => setF({ ...f, battingStyle: e.target.value })} placeholder="Right-hand bat" /></div>
              <div><label className="label">Bowling style</label><input className="field" value={f.bowlingStyle} onChange={(e) => setF({ ...f, bowlingStyle: e.target.value })} placeholder="Right-arm fast" /></div>
              <div><label className="label">Base price (₹)</label><input className="field" required type="number" step="1" min="1" value={f.basePriceCr} onChange={(e) => setF({ ...f, basePriceCr: e.target.value })} /></div>
              <div><label className="label">Category</label>
                <input className="field" list="cats" value={f.category} onChange={(e) => {
                  const c = cats.find((x) => x.name === e.target.value);
                  setF({ ...f, category: e.target.value, basePriceCr: c && !f.basePriceCr ? String(c.basePrice) : f.basePriceCr });
                }} />
                <datalist id="cats">{cats.map((c) => <option key={c.name} value={c.name} />)}</datalist></div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.isOverseas} onChange={(e) => setF({ ...f, isOverseas: e.target.checked })} /> Overseas player (counts toward overseas limit)</label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-gold" disabled={busy}>Save player</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

type Preview = { valid: number; errors: { row: number; message: string }[]; duplicatesInFile: { row: number; name: string }[]; duplicatesExisting: string[] };

function ImportButton({ auctionId, flash }: { auctionId: string; flash: TabProps["flash"] }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(commit: boolean, f: File) {
    const fd = new FormData();
    fd.append("file", f);
    fd.append("commit", commit ? "1" : "0");
    const r = await fetch(`/api/admin/auctions/${auctionId}/import`, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Import failed");
    return j;
  }

  return (
    <>
      <input ref={ref} type="file" hidden accept=".xlsx,.xls,.csv" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        try { setBusy(true); setFile(f); setPv(await send(false, f)); } catch (err) { flash((err as Error).message, "err"); setFile(null); } finally { setBusy(false); }
      }} />
      <button className="btn btn-ghost" onClick={() => ref.current?.click()} disabled={busy}><Upload size={15} /> Import Excel/CSV</button>
      {pv && file && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4">
          <div className="card w-full max-w-xl space-y-3 p-6">
            <h3 className="display text-2xl text-gold">Import preview · {file.name}</h3>
            <p><b className="text-ok">{pv.valid}</b> valid player(s) ready to import.</p>
            {pv.duplicatesExisting.length > 0 && <p className="text-sm text-amber-400">{pv.duplicatesExisting.length} already exist and will be skipped: {pv.duplicatesExisting.slice(0, 5).join(", ")}{pv.duplicatesExisting.length > 5 ? "…" : ""}</p>}
            {pv.duplicatesInFile.length > 0 && <p className="text-sm text-amber-400">{pv.duplicatesInFile.length} duplicate row(s) inside the file will be skipped.</p>}
            {pv.errors.length > 0 && (
              <div><p className="text-sm text-bad">{pv.errors.length} row(s) have errors and will be skipped:</p>
                <ul className="max-h-40 overflow-auto text-xs text-muted">{pv.errors.slice(0, 50).map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}</ul></div>
            )}
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => { setPv(null); setFile(null); }}>Cancel</button>
              <button className="btn btn-gold" disabled={busy || pv.valid === 0} onClick={async () => {
                try { setBusy(true); const j = await send(true, file); flash(`Imported ${j.created} player(s), skipped ${j.skipped}`); setPv(null); setFile(null); }
                catch (err) { flash((err as Error).message, "err"); } finally { setBusy(false); }
              }}>Import {pv.valid} players</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
