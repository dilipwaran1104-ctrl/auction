import { handleError, requireAdmin } from "@/lib/http";
import { buildReport, REPORT_KINDS, ReportKind } from "@/lib/reports";
import { NextResponse } from "next/server";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireAdmin();
    const { id } = await ctx.params;
    const kind = new URL(req.url).searchParams.get("kind") ?? "all";
    if (!REPORT_KINDS.includes(kind as ReportKind)) return NextResponse.json({ error: "Unknown report." }, { status: 400 });
    const r = await buildReport(id, kind as ReportKind);
    if (!r) return NextResponse.json({ error: "Auction not found." }, { status: 404 });
    void actor;
    return new Response(new Uint8Array(r.buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${r.name}"`,
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
