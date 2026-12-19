import { NextResponse } from "next/server";
import { publicSnapshot, resolvePublicAuctionId } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = await resolvePublicAuctionId(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json({ snapshot: null });
  const snapshot = await publicSnapshot(id);
  return NextResponse.json({ snapshot }, { headers: { "Cache-Control": "no-store" } });
}
