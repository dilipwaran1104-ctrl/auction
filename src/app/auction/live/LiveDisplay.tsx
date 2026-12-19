"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useSnapshotStream } from "@/lib/client";
import { formatMoney } from "@/lib/money";
import { TeamBadge } from "@/components/TeamBadge";
import type { PublicSnapshot } from "@/lib/snapshot";

const ROLE: Record<string, string> = { BATSMAN: "Batsman", BOWLER: "Bowler", ALL_ROUNDER: "All-rounder", WICKETKEEPER: "Wicketkeeper" };
/** "side": teams as a large list on the right (default). "bottom": previous version, a row of team cards at the bottom. */
const TEAMS_LAYOUT: "side" | "bottom" = "side";
type Result = NonNullable<PublicSnapshot["lastResult"]> & { seq: number; type: string; price: number | null; playerName: string; photoUrl: string | null; team: { name: string; shortName: string; color: string; logoUrl: string | null } | null };

export default function LiveDisplay({ auctionId }: { auctionId: string | null }) {
  const { snap, conn, empty } = useSnapshotStream<PublicSnapshot>(auctionId);
  const [overlay, setOverlay] = useState<Result | null>(null);
  const seen = useRef<number | null>(null);
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const [isFull, setIsFull] = useState(false);
  const [narrow, setNarrow] = useState(false); // phone-sized screen: stacked layout
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 800px), (max-aspect-ratio: 7/5)");
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const [showSlots, setShowSlots] = useState(false); // team list flips between purse left and slots left every 10 s

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  // Browsers only allow full screen after a click or key press: click anywhere (or press F) to toggle it.
  useEffect(() => {
    if (narrow) return;
    const toggle = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "f" || e.key === "F") toggle(); };
    const onFs = () => setIsFull(!!document.fullscreenElement);
    window.addEventListener("click", toggle);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("click", toggle); window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, [narrow]);
  useEffect(() => { const t = setInterval(() => setShowSlots((v) => !v), 10_000); return () => clearInterval(t); }, []);


  useEffect(() => {
    if (!snap) return;
    offset.current = Date.parse(snap.serverTime) - Date.now();
    const r = snap.lastResult as Result | null;
    if (seen.current === null) { seen.current = r?.seq ?? 0; return; } // page (re)load: don't replay old results
    if (r && r.seq > seen.current) {
      seen.current = r.seq;
      setOverlay(r);
      const t = setTimeout(() => setOverlay(null), 8000);
      return () => clearTimeout(t);
    }
    if (!r) seen.current = Math.max(seen.current, 0);
  }, [snap]);

  if (!snap) {
    return (
      <div className="grid h-screen place-items-center bg-ink text-center">
        <div>
          <div className="display text-5xl text-gold">{empty ? "NO AUCTION CONFIGURED" : "CONNECTING TO LIVE AUCTION"}</div>
          <p className="mt-3 text-muted">{conn === "reconnecting" ? "Trying to reconnect…" : "Please wait"}</p>
        </div>
      </div>
    );
  }

  const { auction: a, stats, currentLot: lot, teams } = snap;
  const remainingMs = a.biddingEndsAt ? Date.parse(a.biddingEndsAt) - (now + offset.current) : null;
  const secs = remainingMs === null ? null : Math.max(0, Math.ceil(remainingMs / 1000));
  const holder = lot?.currentTeam;

  const playerInner = (side: boolean) => (
    <>
          {lot ? (
            <>
              <div className={`relative shrink-0 bg-gradient-to-b from-panel2 to-ink ${side ? "w-[25rem]" : "w-[44%]"}`}>
                {lot.player.photoUrl
                  ? <img key={lot.player.photoUrl} src={lot.player.photoUrl} alt={lot.player.name} className={`anim-fade h-full w-full ${side ? "bg-white object-contain object-bottom" : "object-cover object-top"}`} />
                  : <div className="grid h-full place-items-center display text-[9rem] text-line">{lot.player.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</div>}
                <div className="absolute left-0 top-0 bg-gold px-[1rem] py-[0.3rem] display text-[1.2rem] font-bold text-ink">LOT {lot.lotNumber}</div>
              </div>
              <div key={lot.lotNumber} className={`anim-slide flex min-w-0 flex-1 flex-col justify-center ${side ? "gap-[0.5rem] p-[1.4rem]" : "gap-[0.9rem] p-[2rem]"}`}>
                {lot.player.category && <div className="w-fit rounded border border-gold/60 px-[0.8rem] py-[0.2rem] text-[1rem] font-semibold tracking-[0.25em] text-gold">{lot.player.category.toUpperCase()}</div>}
                <h2 className={`display font-bold uppercase leading-[1] text-white [overflow-wrap:anywhere] ${side ? "text-[3.6rem]" : "text-[4.2rem]"}`}>{lot.player.name}</h2>
                {lot.player.role && <div className="text-[1.6rem] text-gold-soft">{ROLE[lot.player.role] ?? lot.player.role}</div>}
                <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-3 text-[1.15rem]">
                  <Fact k="Batting" v={lot.player.battingStyle ?? "—"} />
                  <Fact k="Bowling" v={lot.player.bowlingStyle ?? "—"} />
                </dl>
                <div className="mt-2 border-t border-line pt-3">
                  <div className="text-[0.95rem] tracking-[0.25em] text-muted">BASE PRICE</div>
                  <div className={`display font-semibold text-white ${side ? "text-[2.2rem]" : "text-[3rem]"}`}>{formatMoney(lot.player.basePrice)}</div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center text-center">
              <div>
                <div className="display text-[3.4rem] text-gold">{a.status === "COMPLETED" ? "AUCTION COMPLETE" : "NEXT PLAYER LOADING"}</div>
                <p className="mt-2 text-[1.3rem] text-muted">{a.status === "COMPLETED" ? "Thank you for watching" : "Stay tuned for the next lot"}</p>
              </div>
            </div>
          )}

    </>
  );
  const bidMain = (
          <div className="relative flex min-h-0 flex-1 flex-col justify-center overflow-hidden rounded-[1.1rem] border-2 px-[2.2rem] py-[1.4rem]" style={{ borderColor: holder?.color ?? "#22336b", background: "linear-gradient(160deg, #0f1c47, #070f2b)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[1.05rem] tracking-[0.3em] text-muted">{lot ? (lot.currentBid === null ? "OPENING BID" : "CURRENT BID") : "BIDDING"}</span>
              <StatusPill open={a.biddingOpen} status={a.status} hasLot={!!lot} />
            </div>
            <div key={lot?.currentBid ?? "none"} className={`display anim-bid font-bold leading-none text-gold ${TEAMS_LAYOUT === "side" ? "text-[5.2rem]" : "text-[9rem]"}`} style={{ textShadow: "0 0 40px rgba(212,175,55,.35)" }}>
              {lot ? (lot.currentBid === null ? formatMoney(lot.player.basePrice) : formatMoney(lot.currentBid)) : <span className="text-line/70">WAITING</span>}
            </div>
            {lot && (
              <div className="mt-3 flex items-center gap-4 min-h-[4.5rem]">
                {holder ? (
                  <>
                    <TeamBadge team={holder} size={72} />
                    <div>
                      <div className="text-[0.95rem] tracking-[0.25em] text-muted">HIGHEST BIDDER</div>
                      <div className="display text-[2.4rem] font-semibold leading-none" style={{ color: holder.color }}>{holder.name}</div>
                    </div>
                  </>
                ) : <div className="text-[1.5rem] text-muted">Waiting for the first bid…</div>}
                {secs !== null && a.biddingOpen && a.status === "LIVE" && (
                  <div className={`ml-auto display text-[4.5rem] font-bold tabular-nums ${secs <= 5 ? "text-red-500 live-dot" : "text-white"}`}>{secs}</div>
                )}
              </div>
            )}
          </div>
  );
  const prevBid = (
            <div className="rounded-[0.9rem] border border-line bg-panel/70 p-[1.1rem]">
              <div className="text-[0.9rem] tracking-[0.25em] text-muted">PREVIOUS BID</div>
              {lot?.previousBid ? (
                <div className="mt-1 flex items-center gap-3">
                  {lot.previousBid.team && <TeamBadge team={lot.previousBid.team} size={40} />}
                  <div><div className="display text-[1.5rem] font-semibold">{formatMoney(lot.previousBid.amount)}</div><div className="text-[0.95rem] text-muted">{lot.previousBid.team?.name}</div></div>
                </div>
              ) : <div className="mt-2 text-[1.2rem] text-muted">—</div>}
            </div>
  );
  const trail = (
            <div className="rounded-[0.9rem] border border-line bg-panel/70 p-[1.1rem]">
              <div className="text-[0.9rem] tracking-[0.25em] text-muted">BID TRAIL · {lot?.bidCount ?? 0} BIDS</div>
              <ul className="mt-1 space-y-[0.2rem] text-[1.05rem]">
                {(lot?.recentBids ?? []).slice(0, 4).map((b) => (
                  <li key={b.seq} className="flex justify-between"><span style={{ color: b.team?.color }}>{b.team?.name}</span><b>{formatMoney(b.amount)}</b></li>
                ))}
                {(!lot || lot.recentBids.length === 0) && <li className="text-muted">No bids yet</li>}
              </ul>
            </div>
  );

  const mobileView = (
    <div className="flex-1 overflow-y-auto overscroll-contain">
     <div className="mx-auto w-full max-w-[34rem]">
      <header className="flex items-center gap-[0.9rem] border-b border-gold/30 px-[1rem] py-[0.7rem]">
        <img src="/vpl-logo-plain.jpeg" alt={a.name} className="h-[4rem] w-[4rem] shrink-0 rounded-[0.6rem] bg-white object-contain" />
        <div className="min-w-0 flex-1">
          <h1 className="sr-only">{a.name}</h1>
          <div className="text-[0.95rem] font-semibold uppercase tracking-[0.2em] text-gold">{a.season}</div>
          <div className="mt-[0.2rem] flex items-center gap-[0.5rem]">
            <span className={`h-[0.7rem] w-[0.7rem] rounded-full ${a.status === "LIVE" ? "bg-red-500 live-dot" : "bg-muted"}`} />
            <span className="display text-[1.25rem] font-semibold tracking-[0.12em]">{a.status === "LIVE" ? "LIVE AUCTION" : a.status === "PAUSED" ? "PAUSED" : a.status === "COMPLETED" ? "COMPLETE" : "STARTING SOON"}</span>
          </div>
        </div>
        <div className="flex gap-[0.9rem]">
          {([["SOLD", stats.sold, "#22c55e"], ["UNSOLD", stats.unsold, "#f87171"], ["LEFT", stats.remaining, "#f1d77a"]] as const).map(([l, v, c]) => (
            <div key={l} className="text-center"><div className="display text-[1.7rem] font-bold leading-none" style={{ color: c }}>{v}</div><div className="mt-[0.15rem] text-[0.62rem] tracking-[0.12em] text-muted">{l}</div></div>
          ))}
        </div>
      </header>
      <div className="space-y-[0.9rem] p-[0.9rem]">
        {!lot ? (
          <section className="grid place-items-center rounded-[1rem] border border-line bg-panel/70 py-[2rem] text-center">
            <img src="/vpl-logo.jpg" alt={a.name} className="h-[24rem] w-[24rem] max-w-full rounded-[1.4rem] object-cover" />
            <div className="display mt-[1.2rem] text-[1.4rem] tracking-[0.25em] text-gold">{a.status === "COMPLETED" ? "AUCTION COMPLETE" : a.season}</div>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-[1rem] border border-line bg-panel/70">
              <div className="relative bg-white">
                {lot.player.photoUrl
                  ? <img key={lot.player.photoUrl} src={lot.player.photoUrl} alt={lot.player.name} className="anim-fade mx-auto h-[24rem] w-full object-contain object-bottom" />
                  : <div className="grid h-[24rem] place-items-center display text-[7rem] text-line">{lot.player.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</div>}
                <div className="absolute left-0 top-0 bg-gold px-[0.8rem] py-[0.2rem] display text-[1rem] font-bold text-ink">LOT {lot.lotNumber}</div>
              </div>
              <div key={lot.lotNumber} className="anim-slide space-y-[0.4rem] p-[1.1rem]">
                {lot.player.category && <div className="w-fit rounded border border-gold/60 px-[0.6rem] py-[0.1rem] text-[0.8rem] font-semibold tracking-[0.2em] text-gold">{lot.player.category.toUpperCase()}</div>}
                <h2 className="display text-[2.6rem] font-bold uppercase leading-[1.05] text-white [overflow-wrap:anywhere]">{lot.player.name}</h2>
                {lot.player.role && <div className="text-[1.3rem] text-gold-soft">{ROLE[lot.player.role] ?? lot.player.role}</div>}
                <dl className="grid grid-cols-2 gap-x-4 text-[1rem]">
                  <Fact k="Batting" v={lot.player.battingStyle ?? "—"} />
                  <Fact k="Bowling" v={lot.player.bowlingStyle ?? "—"} />
                </dl>
                <div className="flex items-baseline justify-between border-t border-line pt-[0.5rem]">
                  <span className="text-[0.8rem] tracking-[0.2em] text-muted">BASE PRICE</span>
                  <span className="display text-[1.8rem] font-semibold text-white">{formatMoney(lot.player.basePrice)}</span>
                </div>
              </div>
            </section>
            <div className="flex flex-col">{bidMain}</div>
            <div className="grid grid-cols-2 gap-[0.7rem]">{prevBid}{trail}</div>
          </>
        )}
        <div className="space-y-[0.5rem] pb-[1rem]">
          {teams.map((tm) => {
            const hot = holder?.id === tm.id;
            return (
              <div key={tm.id} className={`flex items-center gap-[0.8rem] rounded-[0.6rem] border bg-panel/80 px-[0.8rem] py-[0.6rem] ${hot ? "bg-panel2" : ""}`} style={{ borderColor: hot ? tm.color : "#22336b", boxShadow: hot ? `inset 0.3rem 0 0 ${tm.color}, 0 0 1rem ${tm.color}88` : `inset 0.3rem 0 0 ${tm.color}` }}>
                <TeamBadge team={tm} size={40} />
                <span className="display min-w-0 flex-1 text-[1.2rem] font-semibold leading-tight [overflow-wrap:anywhere]">{tm.name}</span>
                <div key={showSlots ? "slots" : "purse"} className="anim-fade text-right">
                  <div className={`display text-[1.7rem] font-bold leading-none ${showSlots ? "text-white" : "text-gold"}`}>{showSlots ? tm.slotsRemaining : formatMoney(tm.remaining)}</div>
                  <div className="mt-[0.15rem] text-[0.62rem] tracking-[0.15em] text-muted">{showSlots ? "SLOTS LEFT" : "PURSE LEFT"}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
     </div>
    </div>
  );

  return (
    <div className={`relative flex w-screen flex-col overflow-hidden bg-ink select-none ${narrow ? "h-[100dvh]" : "h-screen cursor-none"}`} style={{ fontSize: "min(calc(100vw / 120), calc(100vh / 67.5))", background: "radial-gradient(ellipse at 50% -10%, #14256b 0%, #070e2a 45%, #03060f 100%)" }}>
      <style>{narrow ? "html{font-size:min(calc(100vw / 32), 22px)}" : "html{font-size:min(calc(100vw / 120), calc(100vh / 67.5))}"}</style>
      {!isFull && !narrow && <div className="pointer-events-none absolute bottom-[0.8rem] left-1/2 z-40 -translate-x-1/2 rounded-full bg-black/60 px-[1.2rem] py-[0.3rem] text-[0.9rem] tracking-widest text-muted">CLICK ANYWHERE FOR FULL SCREEN</div>}
      {narrow ? mobileView : (<>
      {/* TOP BAR */}
      <header className="flex items-center justify-between border-b border-gold/30 px-[2rem] py-[0.9rem]">
        <div className="flex items-center gap-[1.2rem]">
          <img src="/vpl-logo-plain.jpeg" alt={a.name} className="h-[5.2rem] w-[5.2rem] rounded-[0.8rem] bg-white object-contain" />
          <div>
            <h1 className="sr-only">{a.name}</h1>
            <div className="text-[1.3rem] uppercase tracking-[0.3em] text-gold">{a.season}</div>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-full border border-red-500/60 bg-red-600/15 px-[1.4rem] py-[0.45rem]">
          <span className={`h-[0.9rem] w-[0.9rem] rounded-full ${a.status === "LIVE" ? "bg-red-500 live-dot" : "bg-muted"}`} />
          <span className="display text-[1.7rem] font-semibold tracking-[0.2em]">{a.status === "LIVE" ? "LIVE AUCTION" : a.status === "PAUSED" ? "AUCTION PAUSED" : a.status === "COMPLETED" ? "AUCTION COMPLETE" : "STARTING SOON"}</span>
        </div>
        <div className="flex gap-[2.2rem]">
          <Stat label="SOLD" value={stats.sold} color="#22c55e" />
          <Stat label="UNSOLD" value={stats.unsold} color="#f87171" />
          <Stat label="REMAINING" value={stats.remaining} color="#f1d77a" />
        </div>
      </header>

      {TEAMS_LAYOUT === "side" ? (
        /* ---- SIDE LAYOUT: player + amount on the left, teams as a large list on the right ---- */
        <main className="grid min-h-0 flex-1 grid-cols-[1fr_32rem] gap-[1.4rem] px-[1.6rem] py-[1rem]">
          {!lot ? (
            <section className="relative grid min-h-0 place-items-center overflow-hidden rounded-[1.1rem] border border-line bg-panel/70">
              <div className="anim-fade flex flex-col items-center gap-[2rem] text-center">
                <img src="/vpl-logo.jpg" alt={a.name} className="h-[34rem] w-[34rem] rounded-[2rem] object-cover shadow-[0_0_6rem_rgba(212,175,55,0.25)]" />
                <div className="display text-[2.4rem] tracking-[0.3em] text-gold">{a.status === "COMPLETED" ? "AUCTION COMPLETE" : a.season}</div>
              </div>
            </section>
          ) : (
          <div className="flex min-h-0 flex-col gap-[1rem]">
            <section className="relative flex min-h-0 flex-[0_0_56%] overflow-hidden rounded-[1.1rem] border border-line bg-panel/70">
              {playerInner(true)}
            </section>
            <section className="grid min-h-0 flex-1 grid-cols-[1.5fr_1fr] gap-[1rem]">
              {bidMain}
              <div className="flex min-h-0 flex-col gap-[1rem]">
                <div className="flex-1 [&>div]:h-full">{prevBid}</div>
                <div className="flex-[1.4] [&>div]:h-full">{trail}</div>
              </div>
            </section>
          </div>
          )}
          <aside className="grid min-h-0 grid-rows-10 gap-[0.5rem]">
            {teams.map((t) => {
              const hot = holder?.id === t.id;
              return (
                <div key={t.id} className={`flex min-h-0 min-w-0 items-center gap-[0.9rem] rounded-[0.7rem] border bg-panel/80 px-[1rem] transition-all ${hot ? "bg-panel2" : ""}`} style={{ borderColor: hot ? t.color : "#22336b", boxShadow: hot ? `inset 0.3rem 0 0 ${t.color}, 0 0 1.2rem ${t.color}88` : `inset 0.3rem 0 0 ${t.color}` }}>
                  <TeamBadge team={t} size={56} />
                  <span className="display min-w-0 flex-1 text-[1.5rem] font-semibold leading-tight [overflow-wrap:anywhere]">{t.name}</span>
                  <div key={showSlots ? "slots" : "purse"} className="anim-fade text-right">
                    <div className={`display text-[2.4rem] font-bold leading-none ${showSlots ? "text-white" : "text-gold"}`}>{showSlots ? t.slotsRemaining : formatMoney(t.remaining)}</div>
                    <div className="mt-[0.15rem] text-[0.8rem] tracking-[0.2em] text-muted">{showSlots ? "SLOTS LEFT" : "PURSE LEFT"}</div>
                  </div>
                </div>
              );
            })}
          </aside>
        </main>
      ) : (
        <>
          {/* ---- BOTTOM LAYOUT (previous version): teams as a row of cards under the screen ---- */}
          <main className="grid min-h-0 flex-1 grid-cols-[1.15fr_1fr] gap-[1.6rem] px-[2rem] py-[1.2rem]">
            <section className="relative flex min-h-0 overflow-hidden rounded-[1.1rem] border border-line bg-panel/70">{playerInner(false)}</section>
            <section className="flex min-h-0 flex-col gap-[1rem]">
              {bidMain}
              <div className="grid grid-cols-[1fr_1.3fr] gap-[1rem]">{prevBid}{trail}</div>
            </section>
          </main>
          <footer className="grid grid-cols-10 gap-[0.6rem] border-t border-gold/30 bg-black/30 px-[1.2rem] py-[0.8rem]">
            {teams.map((t) => {
              const hot = holder?.id === t.id;
              return (
                <div key={t.id} className={`min-w-0 rounded-[0.6rem] border bg-panel/80 px-[0.6rem] py-[0.5rem] transition-all ${hot ? "scale-[1.04] bg-panel2" : ""}`} style={{ borderColor: hot ? t.color : "#22336b", boxShadow: hot ? `inset 0 0.3rem 0 ${t.color}, 0 0 1.4rem ${t.color}88` : `inset 0 0.3rem 0 ${t.color}` }}>
                  <div className="flex flex-col items-center gap-[0.2rem] text-center"><TeamBadge team={t} size={44} /><span className="display w-full text-[0.85rem] font-semibold leading-tight [overflow-wrap:anywhere]">{t.name}</span></div>
                  <div className="mt-1 display text-[1.55rem] font-bold leading-none text-gold">{formatMoney(t.remaining)}</div>
                  <div className="mt-1 space-y-[0.1rem] text-[0.82rem] leading-tight text-muted">
                    <div className="flex justify-between"><span>Purse</span><span className="text-white/80">{formatMoney(t.initialPurse)}</span></div>
                    <div className="flex justify-between"><span>Spent</span><span className="text-white/80">{formatMoney(t.spent)}</span></div>
                    <div className="flex justify-between"><span>Retained</span><span className="text-white/80">{t.retainedCount}</span></div>
                    <div className="flex justify-between"><span>Bought</span><span className="text-white/80">{t.playerCount - t.retainedCount}</span></div>
                    <div className="flex justify-between"><span>Slots left</span><span className="text-white/80">{t.slotsRemaining}</span></div>
                  </div>
                </div>
              );
            })}
          </footer>
        </>
      )}
      </>)}

      {/* PAUSED */}
      {a.status === "PAUSED" && (
        <div className="anim-fade absolute inset-0 z-20 grid place-items-center bg-black/70">
          <div className="text-center"><div className={`display font-bold tracking-widest text-amber-400 ${narrow ? "text-[3.2rem]" : "text-[7rem]"}`}>AUCTION PAUSED</div><p className={narrow ? "text-[1.2rem] text-muted" : "text-[1.6rem] text-muted"}>We will resume shortly</p></div>
        </div>
      )}

      {/* SOLD / UNSOLD */}
      {a.tvTeamId && (() => {
        const t = teams.find((x) => x.id === a.tvTeamId);
        if (!t) return null;
        return (
          <div className={`anim-fade absolute inset-0 z-30 grid place-items-center bg-black/80 ${narrow ? "p-[0.8rem]" : "p-[3rem]"}`}>
            <div className={`max-h-full w-full max-w-[114rem] rounded-[1rem] border bg-[#070e2a] ${narrow ? "overflow-y-auto p-[1.1rem]" : "overflow-hidden p-[2.4rem]"}`} style={{ borderColor: t.color }}>
              <div className="flex items-center gap-[1.5rem]">
                <TeamBadge team={t} size={narrow ? 56 : 110} />
                <div>
                  <div className={`display font-bold leading-none ${narrow ? "text-[1.7rem]" : "text-[3.6rem]"}`} style={{ color: t.color }}>{t.name}</div>
                  <div className={`mt-[0.5rem] text-muted ${narrow ? "text-[0.85rem]" : "text-[1.4rem]"}`}>{t.playerCount} / {t.squadCapacity} players · {t.retainedCount} retained · Spent {formatMoney(t.spent)} · Purse left <b className="text-gold">{formatMoney(t.remaining)}</b></div>
                </div>
              </div>
              {t.squad.length === 0
                ? <div className="mt-[3rem] py-[3rem] text-center text-[1.8rem] text-muted">No players bought yet</div>
                : <div className={`grid ${narrow ? "mt-[1rem] grid-cols-1 gap-[0.6rem]" : "mt-[1.8rem] grid-cols-4 gap-[1.2rem]"}`}>
                    {t.squad.map((q, i) => (
                      <div key={i} className="flex items-center gap-[1.1rem] rounded-[0.7rem] border border-line bg-panel/80 p-[0.9rem]">
                        {q.photoUrl
                          ? <img src={q.photoUrl} alt="" className={`shrink-0 rounded-[0.5rem] bg-white object-cover object-top ${narrow ? "h-[6.5rem] w-[5.2rem]" : "h-[13rem] w-[10.4rem]"}`} />
                          : <div className={`grid shrink-0 place-items-center ${narrow ? "h-[6.5rem] w-[5.2rem]" : "h-[13rem] w-[10.4rem]"}`}><div className="grid h-full w-full place-items-center rounded-[0.5rem] bg-panel2 display text-[2rem] text-muted">{q.playerName.split(" ").map((w) => w[0]).slice(0, 2).join("")}</div></div>}
                        <div className="min-w-0">
                          <div className={`display font-semibold leading-tight [overflow-wrap:anywhere] ${narrow ? "text-[1.3rem]" : "text-[1.7rem]"}`}>{q.playerName.replace(/\s*\((owner|captain)\)\s*$/i, "")}</div>
                          {q.tag !== "Captain" && <div className={`mt-[0.4rem] font-bold text-gold ${narrow ? "text-[1.1rem]" : "text-[1.6rem]"}`}>{formatMoney(q.price)}</div>}
                          {q.retained && <div className="mt-[0.4rem] w-fit rounded bg-gold/20 px-[0.6rem] py-[0.15rem] text-[1.05rem] font-bold uppercase tracking-wider text-gold">{q.tag === "Captain" ? "Captain" : "Retained"}</div>}
                        </div>
                      </div>
                    ))}
                  </div>}
            </div>
          </div>
        );
      })()}
      {overlay && <ResultOverlay r={overlay} narrow={narrow} />}

      {conn !== "live" && (
        <div className="absolute bottom-2 right-3 z-30 rounded bg-amber-500/90 px-3 py-1 text-[0.9rem] font-semibold text-black">Reconnecting…</div>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="text-center">
      <div key={value} className="display anim-bid text-[2.8rem] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="text-[0.85rem] tracking-[0.3em] text-muted">{label}</div>
    </div>
  );
}
function Fact({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[0.8rem] tracking-[0.25em] text-muted">{k.toUpperCase()}</dt><dd className="font-semibold text-white">{v}</dd></div>;
}
function StatusPill({ open, status, hasLot }: { open: boolean; status: string; hasLot: boolean }) {
  const [txt, cls] = status === "PAUSED" ? ["PAUSED", "bg-amber-500/20 text-amber-300"] : !hasLot ? ["WAITING", "bg-panel2 text-muted"] : open ? ["BIDDING OPEN", "bg-green-500/20 text-green-300"] : ["BIDDING SOON", "bg-panel2 text-gold-soft"];
  return <span className={`rounded-full px-[1rem] py-[0.25rem] text-[0.95rem] font-bold tracking-[0.2em] ${cls}`}>{txt}</span>;
}

function ResultOverlay({ r, narrow }: { r: Result; narrow: boolean }) {
  const sold = r.type === "SOLD";
  const color = sold ? (r.team?.color ?? "#22c55e") : "#ef4444";
  return (
    <div className="anim-fade absolute inset-0 z-30 grid place-items-center" style={{ background: `radial-gradient(circle at center, ${color}55 0%, rgba(2,5,15,.94) 62%)` }}>
      <div className="text-center">
        <div className={`anim-pop display font-bold leading-none tracking-wider ${narrow ? "text-[4.6rem]" : "text-[11rem]"}`} style={{ color: sold ? "#f1d77a" : "#f87171", textShadow: `0 0 60px ${color}` }}>{sold ? "SOLD!" : "UNSOLD"}</div>
        <div className={`anim-slide mt-4 flex items-center justify-center ${narrow ? "flex-col gap-3 px-[1rem]" : "gap-8"}`}>
          {r.photoUrl && <img src={r.photoUrl} alt="" className={`rounded-xl border-2 object-cover object-top ${narrow ? "h-[9rem] w-[7.2rem]" : "h-[11rem] w-[9rem]"}`} style={{ borderColor: color }} />}
          <div className={narrow ? "text-center" : "text-left"}>
            <div className={`display font-bold uppercase leading-none text-white ${narrow ? "text-[2rem]" : "text-[4.5rem]"}`}>{r.playerName}</div>
            {sold && r.team && (
              <div className={`mt-3 flex items-center gap-4 ${narrow ? "justify-center" : ""}`}>
                <TeamBadge team={r.team} size={narrow ? 56 : 84} />
                <div>
                  <div className={`display font-semibold leading-none ${narrow ? "text-[1.4rem]" : "text-[3rem]"}`} style={{ color: r.team.color }}>{r.team.name}</div>
                  <div className={`display font-bold leading-none text-gold ${narrow ? "text-[2.6rem]" : "text-[5.5rem]"}`}>{formatMoney(r.price)}</div>
                </div>
              </div>
            )}
            {!sold && <div className="mt-3 text-[2rem] text-muted">No bids received</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
