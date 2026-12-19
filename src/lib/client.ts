"use client";
import { useEffect, useRef, useState } from "react";

export const newRequestId = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-xxxx`);

export async function postAction(auctionId: string, body: Record<string, unknown>) {
  const r = await fetch(`/api/admin/auctions/${auctionId}/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId: newRequestId(), ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("Session expired");
  }
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j;
}

export async function uploadImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Upload failed");
  return j.url as string;
}

export type ConnState = "connecting" | "live" | "reconnecting";

/**
 * Subscribes to the SSE stream. Every message is a full snapshot guarded by `version`, so stale or
 * duplicate deliveries are ignored. EventSource reconnects automatically; on reconnect the server
 * immediately sends a fresh snapshot (initial state sync).
 */
export function useSnapshotStream<T extends { auction: { version: number } }>(auctionId?: string | null) {
  const [snap, setSnap] = useState<T | null>(null);
  const [conn, setConn] = useState<ConnState>("connecting");
  const [empty, setEmpty] = useState(false);
  const last = useRef(-1);
  const lastMsg = useRef(Date.now());

  useEffect(() => {
    let es: EventSource | null = null;
    let stopped = false;
    const url = `/api/public/stream${auctionId ? `?id=${auctionId}` : ""}`;

    const open = () => {
      if (stopped) return;
      es = new EventSource(url);
      es.addEventListener("snapshot", (ev) => {
        lastMsg.current = Date.now();
        const data = JSON.parse((ev as MessageEvent).data) as T;
        setConn("live");
        setEmpty(false);
        if (data.auction.version === last.current) return; // duplicate
        // accept lower versions only when the stream switched auctions or the DB was restored
        last.current = data.auction.version;
        setSnap(data);
      });
      es.addEventListener("empty", () => { setEmpty(true); setConn("live"); });
      es.onopen = () => { lastMsg.current = Date.now(); };
      es.onerror = () => { setConn("reconnecting"); };
    };
    open();
    // If the connection silently stalls (no data or ping for 40s), rebuild it.
    const watchdog = setInterval(() => {
      if (Date.now() - lastMsg.current > 40000) {
        es?.close();
        lastMsg.current = Date.now();
        open();
      }
    }, 5000);
    const onOnline = () => { es?.close(); open(); };
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      clearInterval(watchdog);
      window.removeEventListener("online", onOnline);
      es?.close();
    };
  }, [auctionId]);

  return { snap, conn, empty };
}
