import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createAuction } from "@/lib/engine";
import { createAuctionSchema } from "@/lib/schemas";
import { handleError, requireAdmin, sameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireAdmin();
    const list = await prisma.auctionSession.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, season: true, status: true, isActiveDisplay: true, createdAt: true, _count: { select: { lots: true } } },
    });
    return NextResponse.json({ auctions: list });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const actor = await requireAdmin();
    const d = createAuctionSchema.parse(await req.json());
    if (d.minSquad > d.maxSquad) return NextResponse.json({ error: "Minimum squad cannot exceed maximum squad." }, { status: 400 });
    const a = await createAuction({ ...d, actor });
    return NextResponse.json({ id: a.id });
  } catch (e) {
    return handleError(e);
  }
}
