import { NextResponse } from "next/server";
import { adminState } from "@/lib/snapshot";
import { handleError, requireAdmin } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await ctx.params;
    const s = await adminState(id);
    if (!s) return NextResponse.json({ error: "Auction not found." }, { status: 404 });
    return NextResponse.json(s);
  } catch (e) {
    return handleError(e);
  }
}
