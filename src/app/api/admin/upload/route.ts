import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { handleError, requireAdmin, sameOrigin } from "@/lib/http";
import { AuctionError } from "@/lib/engine";
import { UPLOAD_DIR, sniffImage } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    await requireAdmin();
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AuctionError("No file uploaded.");
    if (file.size > 4 * 1024 * 1024) throw new AuctionError("Image must be 4 MB or smaller.");
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = sniffImage(buf);
    if (!ext) throw new AuctionError("Only PNG, JPEG or WebP images are allowed.");
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(path.join(UPLOAD_DIR, name), buf);
    return NextResponse.json({ url: `/api/uploads/${name}` });
  } catch (e) {
    return handleError(e);
  }
}
