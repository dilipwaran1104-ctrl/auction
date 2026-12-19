import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuctionError } from "./engine";
import { getAdmin } from "./auth";

export async function requireAdmin(): Promise<string> {
  const a = await getAdmin();
  if (!a) throw new AuctionError("Unauthorized", 401);
  return a;
}

export function handleError(e: unknown) {
  if (e instanceof AuctionError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  }
  console.error(e);
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}

/** Rejects cross-site form posts: admin APIs accept JSON or same-origin multipart only. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("host");
  if (new URL(origin).host !== host) throw new AuctionError("Cross-origin request blocked.", 403);
}
