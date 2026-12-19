"use client";
import { useEffect, useMemo, useState } from "react";
import { Play, Pause, Gavel, Check, X, Undo2, Shuffle, SkipForward, RotateCcw, Flag, Trash2, Tv } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { incrementFor, type IncrementRule } from "@/lib/rules";
import { roleLabel, type TabProps } from "./types";

export default function ControlTab({ s, act }: TabProps) {
  const lot = s.lots.find((l) => l.id === s.currentLotId) ?? null;
  const rules = s.incrementRules as IncrementRule[];
  const [amountCr, setAmountCr] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const live = s.status === "LIVE";

  const nextValid = useMemo(() => {
    if (!lot) return null;
    return lot.currentBid === null ? lot.player.basePrice : lot.currentBid + incrementFor(lot.currentBid, rules);
  }, [lot, rules]);

  // keep the suggested amount in sync with the latest valid bid after each change
  useEffect(() => {
    if (nextValid !== null) setAmountCr(String(nextValid));
    else setAmountCr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lot?.id, lot?.currentBid]);

  const run = async (body: Record<string, unknown>, msg?: string) => {
    if (busy) return false;
    setBusy(true);
    const ok = await act(body, msg);
    setBusy(false);
    return ok;
  };

  const amount = Math.round(Number(amountCr));
  const step = lot && lot.currentBid !== null ? incrementFor(lot.currentBid, rules) : null;
  const bidOpen = live && s.biddingOpen && !!lot;
  const hasOverseas = s.lots.some((l) => l.player.isOverseas);
  const holder = s.teams.find((t) => t.id === lot?.currentTeamId);
  // one click on a team places the bid: the amount box (kept in sync with the next valid bid) is used as is
  const bidFor = (id: string) => {
    const amt = Number.isFinite(amount) && amount > 0 ? amount : nextValid;
    if (amt === null || busy) return;
    void run({ type: "placeBid", teamId: id, amount: amt }, `${s.teams.find((t) => t.id === id)?.name}: ${formatMoney(amt)}`);
  };

  const upcoming = s.lots.filter((l) => (l.status === "UPCOMING" || l.status === "UNSOLD") && l.id !== s.currentLotId)
    .filter((l) => !search || l.player.name.toLowerCase().includes(search.toLowerCase()) || (l.player.category ?? "").toLowerCase().includes(search.toLowerCase()));
  const pool = s.lots.filter((l) => l.status === "UPCOMING");
  const pickNext = () => pool[0];
  const pickRandom = () => pool[Math.floor(Math.random() * pool.length)];

  if (s.status === "SETUP") {
    return (
      <div className="card mx-auto max-w-2xl p-8 text-center space-y-4">
        <h2 className="display text-2xl text-gold">Ready to begin?</h2>
        <p className="text-muted">{s.lots.length} players and {s.teams.length} teams configured. Teams, purse and player pool can still be edited. Once you start, purse and squad rules lock.</p>
        <button className="btn btn-gold !px-8 !py-3 text-base" disabled={busy || s.lots.length === 0} onClick={() => run({ type: "start" }, "Auction is LIVE")}><Play size={18} /> Start auction</button>
        {s.lots.length === 0 && <p className="text-sm text-amber-400">Add or import players first.</p>}
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr_340px]">
      {/* LEFT: current player */}
      <section className="space-y-3">
        <div className="card overflow-hidden">
          {lot ? (
            <>
              <div className="flex gap-3 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {lot.player.photoUrl ? <img src={lot.player.photoUrl} alt="" className="h-28 w-24 rounded-lg object-cover border border-line" /> : <div className="grid h-28 w-24 place-items-center rounded-lg border border-line bg-panel2 text-3xl text-muted">?</div>}
                <div className="min-w-0">
                  <div className="text-xs text-gold">LOT #{lot.lotNumber}</div>
                  <div className="display text-2xl font-semibold leading-tight">{lot.player.name}</div>
                  <div className="text-sm text-muted">{[roleLabel(lot.player.role), lot.player.nationality].filter(Boolean).join(" · ")}{lot.player.isOverseas ? " ✈" : ""}</div>
                  <div className="mt-1 text-sm">Base <b className="text-gold">{formatMoney(lot.player.basePrice)}</b>{lot.player.category ? ` · ${lot.player.category}` : ""}</div>
                </div>
              </div>
              <div className="border-t border-line bg-ink/60 p-4">
                <div className="label">Current bid</div>
                <div className="display text-4xl font-bold text-gold">{formatMoney(lot.currentBid)}</div>
                <div className="text-sm" style={{ color: holder?.color }}>{holder ? `${holder.name}` : "No bids yet"}</div>
                <div className="mt-1 text-xs text-muted">{lot.bidCount} bid{lot.bidCount === 1 ? "" : "s"} · {s.biddingOpen ? "Bidding OPEN" : "Bidding not open"}</div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-muted">No player on the block.<br />Pick one from the list →</div>
          )}
        </div>

        <div className="card p-3 grid grid-cols-2 gap-2">
          {!s.biddingOpen && lot && <button className="btn btn-gold col-span-2" disabled={busy || !live} onClick={() => run({ type: "startBidding" }, "Bidding open")}><Gavel size={16} /> Start bidding</button>}
          {lot && <button className="btn btn-ghost col-span-2" disabled={busy || lot.bidCount > 0} title={lot.bidCount > 0 ? "Has bids: mark SOLD / UNSOLD or withdraw the bids first" : undefined} onClick={() => run({ type: "clearPlayer" }, "Player removed, TV shows the logo")}><X size={15} /> Deselect player (show logo on TV)</button>}
          <button className="btn btn-ok" disabled={busy || !lot || !live || lot.bidCount === 0} onClick={() => lot && run({ type: "sold", lotId: lot.id }, "SOLD!")}><Check size={16} /> SOLD</button>
          <button className="btn btn-bad" disabled={busy || !lot || !live || (lot?.bidCount ?? 0) > 0} onClick={() => lot && run({ type: "unsold", lotId: lot.id }, "Marked UNSOLD")}><X size={16} /> UNSOLD</button>
          <button className="btn btn-ghost" disabled={busy || !lot || lot.bidCount === 0} onClick={() => run({ type: "withdrawBid" }, "Last bid withdrawn")}><Trash2 size={15} /> Withdraw bid</button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm("Undo the most recent SOLD / UNSOLD decision? Purse and squad will be restored.")) void run({ type: "undo" }, "Last decision undone"); }}><Undo2 size={15} /> Undo last</button>
          {live
            ? <button className="btn btn-warn" disabled={busy} onClick={() => run({ type: "pause" }, "Auction paused")}><Pause size={15} /> Pause</button>
            : s.status === "PAUSED" ? <button className="btn btn-ok" disabled={busy} onClick={() => run({ type: "resume" }, "Auction resumed")}><Play size={15} /> Resume</button> : <span />}
          <button className="btn btn-ghost" disabled={busy || !!lot || s.status === "COMPLETED"} onClick={() => { if (confirm("Mark the entire auction as completed?")) void run({ type: "complete" }, "Auction completed"); }}><Flag size={15} /> Complete</button>
        </div>
        {s.status === "PAUSED" && <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 p-3 text-sm text-amber-300">Auction is PAUSED. The public screen shows a paused banner. Bidding is blocked.</div>}

        <div className="card p-3">
          <div className="label">Bid history · this player</div>
          <ul className="max-h-48 space-y-1 overflow-auto text-sm">
            {s.currentBids.length === 0 && <li className="text-muted">—</li>}
            {s.currentBids.map((b) => {
              const t = s.teams.find((x) => x.id === b.teamId);
              return <li key={b.id} className={`flex justify-between ${b.voided ? "line-through opacity-40" : ""}`}><span style={{ color: t?.color }}>{t?.name}</span><b>{formatMoney(b.amount)}</b></li>;
            })}
          </ul>
        </div>
      </section>

      {/* CENTER: teams + bid entry */}
      <section className="space-y-3">
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <div>
              <div className="label">Place a bid</div>
              <div className="display text-xl">{bidOpen && nextValid !== null ? `Click a team to bid ${formatMoney(Number.isFinite(amount) && amount > 0 ? amount : nextValid)}` : "Select a player to start bidding"}</div>
            </div>
            <div className="ml-auto flex items-end gap-2">
              <div>
                <label className="label" htmlFor="amt">Bid amount (₹)</label>
                <input id="amt" className="field !w-36 !text-lg font-bold" type="number" step="1" value={amountCr} onChange={(e) => setAmountCr(e.target.value)} disabled={!bidOpen} />
              </div>
              <div className="flex flex-col gap-1">
                <button className="btn btn-ghost !py-1" disabled={!bidOpen || !step} onClick={() => setAmountCr(String((Number.isFinite(amount) && amount > 0 ? amount : (lot?.currentBid ?? 0)) + (step ?? 0)))}>+{step ? formatMoney(step) : "step"}</button>
                {nextValid !== null && <button className="btn btn-ghost !py-1" disabled={!bidOpen} onClick={() => setAmountCr(String(nextValid))}>Next {formatMoney(nextValid)}</button>}
              </div>
            </div>
          </div>
          {!bidOpen && lot && live && <p className="text-sm text-amber-400">Press “Start bidding” to open bids for this player.</p>}
        </div>

        {s.tvTeamId && (
          <div className="flex items-center justify-between rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
            <span><Tv size={14} className="mr-1 inline text-gold" />TV is showing the squad of <b className="text-gold">{s.teams.find((x) => x.id === s.tvTeamId)?.name}</b></span>
            <button className="btn btn-ghost !py-1" disabled={busy} onClick={() => run({ type: "showTeamOnTv", teamId: null }, "Squad hidden on TV")}>Hide from TV</button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {s.teams.map((t) => {
            const remaining = t.initialPurse - t.spent;
            const isHolder = t.id === lot?.currentTeamId;
            const overseasBlocked = lot?.player.isOverseas && t.overseasCount >= t.overseasLimit;
            const full = t.playerCount >= t.squadCapacity;
            const cantAfford = nextValid !== null && remaining < nextValid;
            const blocked = !!lot && (overseasBlocked || full || cantAfford);
            const onTv = s.tvTeamId === t.id;
            return (
              <div key={t.id} className="relative">
              <button onClick={() => bidFor(t.id)} disabled={!bidOpen || busy || isHolder || blocked}
                className={`relative w-full rounded-lg border p-3 text-left transition ${isHolder ? "bg-panel2" : "bg-panel hover:bg-panel2 active:scale-[0.98]"} ${blocked ? "opacity-50" : ""} disabled:cursor-not-allowed`}
                style={{ borderColor: isHolder ? t.color : undefined, boxShadow: `inset 5px 0 0 ${t.color}` }}>
                <div className="display text-base font-semibold leading-tight">{t.name}</div>
                <div className="mt-1 text-sm font-bold text-gold">{formatMoney(remaining)}</div>
                <div className="text-[11px] text-muted">{t.playerCount}/{t.squadCapacity}{hasOverseas ? ` · ✈ ${t.overseasCount}/${t.overseasLimit}` : ""}</div>
                {isHolder && <span className="absolute right-2 top-2 rounded bg-gold px-1.5 text-[10px] font-bold text-ink">HIGH</span>}
                {blocked && <div className="text-[10px] text-bad">{full ? "Squad full" : overseasBlocked ? "Overseas full" : "Low purse"}</div>}
              </button>
              <button type="button" title={onTv ? "Hide squad from TV" : "Show squad on TV"} aria-label={onTv ? "Hide squad from TV" : "Show squad on TV"} disabled={busy}
                onClick={() => run({ type: "showTeamOnTv", teamId: onTv ? null : t.id }, onTv ? "Squad hidden on TV" : `${t.name} squad is on TV`)}
                className={`absolute bottom-2 right-2 rounded p-1.5 ${onTv ? "bg-gold text-ink" : "bg-panel2 text-muted hover:text-gold"}`}><Tv size={14} /></button>
              </div>
            );
          })}
        </div>
      </section>

      {/* RIGHT: player pool */}
      <section className="card flex max-h-[calc(100vh-110px)] flex-col p-3">
        <div className="mb-2 flex gap-2">
          <button className="btn btn-ghost flex-1" disabled={busy || !live || pool.length === 0} onClick={() => { const p = pickNext(); if (p) void run({ type: "selectPlayer", lotId: p.id }); }}><SkipForward size={15} /> Next</button>
          <button className="btn btn-ghost flex-1" disabled={busy || !live || pool.length === 0} onClick={() => { const p = pickRandom(); if (p) void run({ type: "selectPlayer", lotId: p.id }); }}><Shuffle size={15} /> Random</button>
        </div>
        <input className="field mb-2" placeholder="Search player or category…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="mb-1 text-xs text-muted">{pool.length} upcoming · {s.lots.filter((l) => l.status === "UNSOLD").length} unsold (can be re-auctioned)</div>
        <ul className="flex-1 space-y-1 overflow-auto pr-1">
          {upcoming.map((l) => (
            <li key={l.id}>
              <button disabled={busy || !live} onClick={() => run({ type: "selectPlayer", lotId: l.id })} className="flex w-full items-center justify-between rounded-md border border-line bg-ink/50 px-3 py-2 text-left hover:border-gold disabled:opacity-50">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{l.player.name}{l.status === "UNSOLD" && <RotateCcw size={11} className="ml-1 inline text-bad" />}</span>
                  <span className="text-[11px] text-muted">#{l.lotNumber}{roleLabel(l.player.role) ? ` · ${roleLabel(l.player.role)}` : ""}{l.player.isOverseas ? " ✈" : ""}{l.player.category ? ` · ${l.player.category}` : ""}</span>
                </span>
                <span className="text-sm font-bold text-gold">{formatMoney(l.player.basePrice)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
