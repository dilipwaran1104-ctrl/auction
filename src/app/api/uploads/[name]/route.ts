import { readFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR, MIME } from "@/lib/uploads";

// Public, read-only image serving (player photos / team logos). Only uuid-named image files resolve.
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const m = /^[0-9a-f-]{36}\.(png|jpg|webp)$/.exec(name);
  if (!m) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(UPLOAD_DIR, name));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": MIME[m[1]], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
