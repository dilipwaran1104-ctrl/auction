"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Tv, Wifi, WifiOff, Radio, Download } from "lucide-react";
import { postAction, useSnapshotStream } from "@/lib/client";
import type { AState, Act } from "./types";
import ControlTab from "./ControlTab";
import PlayersTab from "./PlayersTab";
import TeamsTab from "./TeamsTab";
import HistoryTab from "./HistoryTab";
import SettingsTab from "./SettingsTab";

const TABS = ["Control", "Players", "Teams", "History", "Settings"] as const;
type Tab = (typeof TABS)[number];

export default function Console({ auctionId }: { auctionId: string }) {
  const [s, setS] = useState<AState | null>(null);
  const [tab, setTab] = useState<Tab>("Control");
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  const [loadError, setLoadError] = useState("");
  const { snap, conn } = useSnapshotStream<{ auction: { version: number } }>(auctionId);
  const fetching = useRef(false);
  const again = useRef(false);

  const load = useCallback(async () => {
    if (fetching.current) { again.current = true; return; }
    fetching.current = true;
    try {
      do {
        again.current = false;
        const r = await fetch(`/api/admin/auctions/${auctionId}`, { cache: "no-store" });
        if (r.status === 401) { window.location.href = "/admin/login"; return; }
        if (!r.ok) { setLoadError((await r.json().catch(() => ({}))).error ?? "Failed to load"); return; }
        setS(await r.json());
        setLoadError("");
      } while (again.current);
    } finally { fetching.current = false; }
  }, [auctionId]);

  useEffect(() => { void load(); }, [load]);
  // any change pushed by the server (including ones from another browser) refreshes admin state
  useEffect(() => { if (snap) void load(); }, [snap?.auction.version, load, snap]);

  const flash = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), kind === "err" ? 6000 : 2500);
  }, []);

  const act: Act = useCallback(async (body, okMsg) => {
    try {
      await postAction(auctionId, body);
      if (okMsg) flash(okMsg);
      await load();
      return true;
    } catch (e) {
      flash((e as Error).message, "err");
      return false;
    }
  }, [auctionId, flash, load]);

  if (loadError) return <main className="p-8"><p className="text-bad">{loadError}</p><Link href="/admin" className="underline">Back</Link></main>;
  if (!s) return <main className="p-8 text-muted">Loading…</main>;

  const statusColor = s.status === "LIVE" ? "bg-ok" : s.status === "PAUSED" ? "bg-amber-500" : "bg-muted";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-2.5">
          <Link href="/admin" className="btn btn-ghost !px-2" aria-label="All auctions"><ArrowLeft size={16} /></Link>
          <div className="min-w-0">
            <div className="display truncate text-lg font-semibold text-gold leading-tight">{s.name}</div>
            <div className="text-xs text-muted">{s.season}</div>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold tracking-wider">
            <span className={`h-2 w-2 rounded-full ${statusColor} ${s.status === "LIVE" ? "live-dot" : ""}`} />{s.status}
          </span>
          <nav className="ml-2 flex gap-1" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === t ? "bg-gold text-ink" : "text-muted hover:text-white"}`}>{t}</button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className={`flex items-center gap-1 text-xs ${conn === "live" ? "text-ok" : "text-amber-400"}`}>
              {conn === "live" ? <Wifi size={14} /> : <WifiOff size={14} />}{conn === "live" ? "Synced" : "Reconnecting…"}
            </span>
            {!s.isActiveDisplay && (
              <button className="btn btn-ghost" onClick={() => act({ type: "setActiveDisplay" }, "This auction is now on the public display")}><Radio size={15} /> Show on TV</button>
            )}
            <Link href={`/auction/live?id=${s.id}`} target="_blank" className="btn btn-ghost"><Tv size={15} /> TV display</Link>
            <a href={`/api/admin/auctions/${s.id}/export?kind=all`} className="btn btn-ghost"><Download size={15} /> Export</a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] p-4">
        {tab === "Control" && <ControlTab s={s} act={act} flash={flash} />}
        {tab === "Players" && <PlayersTab s={s} act={act} flash={flash} />}
        {tab === "Teams" && <TeamsTab s={s} act={act} flash={flash} />}
        {tab === "History" && <HistoryTab s={s} act={act} flash={flash} />}
        {tab === "Settings" && <SettingsTab s={s} act={act} flash={flash} />}
      </main>

      {toast && (
        <div role="status" className={`fixed bottom-5 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-lg px-5 py-3 text-sm font-semibold shadow-2xl anim-slide ${toast.kind === "err" ? "bg-bad text-white" : "bg-ok text-white"}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
