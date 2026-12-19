"use client";
import { useState } from "react";
import { Upload, Tv } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { uploadImage } from "@/lib/client";
import { TeamBadge } from "@/components/TeamBadge";
import type { TabProps, TeamRow } from "./types";

export default function TeamsTab({ s, act, flash }: TabProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const locked = s.status !== "SETUP";
  const hasOverseas = s.lots.some((l) => l.player.isOverseas);
  const open = s.teams.find((t) => t.id === openId) ?? null;
  return (
    <div className="space-y-4">
      {locked && <p className="text-sm text-muted">Team names and squad limits are locked once the auction has started. Purse, logos and colours can still be changed (a purse can&apos;t go below what the team has already spent).</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {s.teams.map((t) => {
          const squad = s.squads.filter((q) => q.teamId === t.id);
          return (
            <div key={t.id} className="card p-4" style={{ borderTop: `4px solid ${t.color}` }}>
              <div className="flex items-center gap-3">
                <TeamBadge team={t} size={44} />
                <div className="min-w-0"><div className="display text-lg font-semibold leading-tight">{t.name}</div></div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted">Purse</dt><dd className="text-right">{formatMoney(t.initialPurse)}</dd>
                <dt className="text-muted">Spent</dt><dd className="text-right">{formatMoney(t.spent)}</dd>
                <dt className="text-muted">Remaining</dt><dd className="text-right font-bold text-gold">{formatMoney(t.initialPurse - t.spent)}</dd>
                <dt className="text-muted">Players</dt><dd className="text-right">{t.playerCount}/{t.squadCapacity}</dd>
                {hasOverseas && <><dt className="text-muted">Indian / Overseas</dt><dd className="text-right">{t.indianCount} / {t.overseasCount} (max {t.overseasLimit})</dd></>}
              </dl>
              {squad.length > 0 && (
                <details className="mt-2 text-sm" open><summary className="cursor-pointer text-muted">Squad ({squad.length})</summary>
                  <ul className="mt-2 space-y-2">{squad.map((q) => <li key={q.playerId} className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {q.photoUrl ? <img src={q.photoUrl} alt="" className="h-12 w-10 rounded object-cover object-top" /> : <span className="grid h-12 w-10 place-items-center rounded bg-panel2 text-xs text-muted">{q.playerName[0]}</span>}
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{q.playerName}{q.isOverseas ? " ✈" : ""}</span>{q.retained && <span className="text-[10px] font-bold uppercase tracking-wide text-gold">Retained</span>}</span><span className="text-gold">{formatMoney(q.price)}</span></li>)}</ul></details>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className={`btn ${s.tvTeamId === t.id ? "btn-gold" : "btn-ghost"}`} onClick={() => void act({ type: "showTeamOnTv", teamId: s.tvTeamId === t.id ? null : t.id }, s.tvTeamId === t.id ? "Squad hidden on TV" : `${t.name} squad is on TV`)}>
                  <Tv size={15} /> {s.tvTeamId === t.id ? "Hide from TV" : "Show on TV"}</button>
                <button className="btn btn-ghost" onClick={() => setOpenId(t.id)}>Edit team</button>
              </div>
            </div>
          );
        })}
      </div>
      {open && <EditTeam key={open.id} t={open} locked={locked} onClose={() => setOpenId(null)} act={act} flash={flash} />}
    </div>
  );
}

function EditTeam({ t, locked, onClose, act, flash }: { t: TeamRow; locked: boolean; onClose: () => void; act: TabProps["act"]; flash: TabProps["flash"] }) {
  const [f, setF] = useState({ name: t.name, shortName: t.shortName, color: t.color, logoUrl: t.logoUrl ?? "", purse: String(t.initialPurse), cap: String(t.squadCapacity), os: String(t.overseasLimit) });
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} className="card w-full max-w-lg space-y-3 p-6" onSubmit={async (e) => {
        e.preventDefault();
        const data: Record<string, unknown> = { teamId: t.id, color: f.color, logoUrl: f.logoUrl || null };
        data.initialPurse = Math.round(Number(f.purse));
        if (!locked) Object.assign(data, { name: f.name, shortName: f.shortName, squadCapacity: Number(f.cap), overseasLimit: Number(f.os) });
        if (await act({ type: "updateTeam", data }, "Team updated")) onClose();
      }}>
        <h3 className="display text-2xl text-gold">Edit {t.name}</h3>
        <div className="flex items-center gap-3">
          <TeamBadge team={{ ...t, color: f.color, logoUrl: f.logoUrl || null, shortName: f.shortName }} size={56} />
          <label className="btn btn-ghost cursor-pointer"><Upload size={15} /> Logo
            <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file) return;
              try { setF({ ...f, logoUrl: await uploadImage(file) }); } catch (err) { flash((err as Error).message, "err"); }
            }} /></label>
          {f.logoUrl && <button type="button" className="text-sm text-muted underline" onClick={() => setF({ ...f, logoUrl: "" })}>Remove</button>}
          <div className="ml-auto"><label className="label">Accent colour</label><input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="h-9 w-14 rounded border border-line bg-transparent" /></div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2"><label className="label">Team name</label><input className="field" disabled={locked} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label">Short</label><input className="field" disabled={locked} maxLength={6} value={f.shortName} onChange={(e) => setF({ ...f, shortName: e.target.value.toUpperCase() })} /></div>
          <div><label className="label">Purse (₹)</label><input className="field" type="number" step="1" min={t.spent} value={f.purse} onChange={(e) => setF({ ...f, purse: e.target.value })} /></div>
          <div><label className="label">Squad capacity</label><input className="field" type="number" disabled={locked} value={f.cap} onChange={(e) => setF({ ...f, cap: e.target.value })} /></div>
          <div><label className="label">Overseas limit</label><input className="field" type="number" disabled={locked} value={f.os} onChange={(e) => setF({ ...f, os: e.target.value })} /></div>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-gold">Save</button></div>
      </form>
    </div>
  );
}
