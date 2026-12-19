import { bus } from "@/lib/bus";
import { prisma } from "@/lib/db";
import { publicSnapshot, resolvePublicAuctionId } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-Sent Events. Sends the full public snapshot on connect, then again whenever the
 * auction's `version` changes. The in-process bus makes this instant; a 1.5s DB version poll
 * guarantees correctness across processes and after missed notifications.
 */
export async function GET(req: Request) {
  const id = await resolvePublicAuctionId(new URL(req.url).searchParams.get("id"));
  const enc = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastVersion = -1;
      let busy = false;
      const send = (chunk: string) => {
        if (!closed) {
          try { controller.enqueue(enc.encode(chunk)); } catch { closed = true; }
        }
      };
      const push = async (force = false) => {
        if (busy || closed || !id) return;
        busy = true;
        try {
          const row = await prisma.auctionSession.findUnique({ where: { id }, select: { version: true } });
          if (!row) return;
          if (!force && row.version === lastVersion) return;
          const snap = await publicSnapshot(id);
          if (snap) {
            lastVersion = snap.auction.version;
            send(`id: ${snap.auction.version}\nevent: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
          }
        } catch {
          /* transient DB error; next tick retries */
        } finally {
          busy = false;
        }
      };

      send("retry: 2000\n\n");
      if (!id) send(`event: empty\ndata: {}\n\n`);
      await push(true);

      const onChange = (changed: string) => { if (changed === id) void push(); };
      bus.on("change", onChange);
      const poll = setInterval(() => void push(), 1500);
      const beat = setInterval(() => send(`: ping\n\n`), 15000);
      cleanup = () => {
        closed = true;
        clearInterval(poll);
        clearInterval(beat);
        bus.off("change", onChange);
      };
      req.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch {} });
    },
    cancel() { cleanup(); },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
