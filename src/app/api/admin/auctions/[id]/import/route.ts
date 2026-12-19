import { NextResponse } from "next/server";
import { handleError, requireAdmin, sameOrigin } from "@/lib/http";
import { AuctionError, importPlayers } from "@/lib/engine";
import { parsePlayerSheet, sampleTemplate } from "@/lib/importer";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAdmin();
    return new Response(new Uint8Array(sampleTemplate()), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="players-template.xlsx"',
      },
    });
  } catch (e) {
    return handleError(e);
  }
}

// POST multipart: file, commit=1|0 (0 = validate only / preview)
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(req);
    const actor = await requireAdmin();
    const { id } = await ctx.params;
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AuctionError("No file uploaded.");
    if (file.size > 5 * 1024 * 1024) throw new AuctionError("File must be 5 MB or smaller.");
    const name = file.name.toLowerCase();
    if (!/\.(xlsx|xls|csv)$/.test(name)) throw new AuctionError("Upload an .xlsx, .xls or .csv file.");
    const report = parsePlayerSheet(Buffer.from(await file.arrayBuffer()));

    // detect duplicates against players already in this auction
    const existing = await prisma.player.findMany({ where: { auctionId: id }, select: { name: true, nationality: true } });
    const have = new Set(existing.map((e) => `${e.name.toLowerCase()}|${e.nationality.toLowerCase()}`));
    const duplicatesExisting = report.valid.filter((p) => have.has(`${p.name.toLowerCase()}|${p.nationality.toLowerCase()}`)).map((p) => p.name);

    if (form.get("commit") !== "1") {
      return NextResponse.json({
        preview: true,
        valid: report.valid.length,
        errors: report.errors,
        duplicatesInFile: report.duplicatesInFile,
        duplicatesExisting,
        sample: report.valid.slice(0, 5).map((p) => ({ name: p.name, role: p.role, nationality: p.nationality, basePrice: p.basePrice })),
      });
    }
    const out = await importPlayers(id, actor, undefined, report.valid);
    return NextResponse.json({ preview: false, ...(out.result?.payload ?? {}), errors: report.errors });
  } catch (e) {
    return handleError(e);
  }
}
