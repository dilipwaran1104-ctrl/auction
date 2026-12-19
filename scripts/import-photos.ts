// Matches files in ./player-photos to players by name and sets their photo.
// Usage: npm run photos:import [-- --auction=<id or name>]   (default: the active/only LIVE or latest auction)
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../src/lib/db";
import { sniffImage, UPLOAD_DIR } from "../src/lib/uploads";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const DIR = path.resolve("player-photos");

/** Removes the empty white strip above the head so the face sits at the top of the card. */
async function trimTopWhite(buf: Buffer, ext: string): Promise<Buffer> {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: c } = info;
  let first = h;
  for (let y = 0; y < h && first === h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * c;
      if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) { first = y; break; }
    }
  }
  const top = Math.max(0, first - Math.round(h * 0.015));
  if (top < h * 0.02) return buf;
  const p = sharp(buf).extract({ left: 0, top, width: w, height: h - top });
  return ext === "png" ? p.png().toBuffer() : ext === "webp" ? p.webp({ quality: 92 }).toBuffer() : p.jpeg({ quality: 92 }).toBuffer();
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--auction="))?.split("=")[1];
  const auction = arg
    ? await prisma.auctionSession.findFirst({ where: { OR: [{ id: arg }, { name: arg }] } })
    : await prisma.auctionSession.findFirst({ orderBy: [{ isActiveDisplay: "desc" }, { createdAt: "desc" }] });
  if (!auction) throw new Error("Auction not found.");
  console.log(`Auction: ${auction.name} (${auction.id})`);

  const players = await prisma.player.findMany({ where: { auctionId: auction.id } });
  const byName = new Map<string, typeof players>();
  for (const p of players) byName.set(norm(p.name), [...(byName.get(norm(p.name)) ?? []), p]);

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const files = fs.readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  let ok = 0; const unmatched: string[] = []; const bad: string[] = [];
  for (const f of files) {
    const matches = byName.get(norm(f.replace(/\.[^.]+$/, ""))) ?? [];
    if (matches.length !== 1) { unmatched.push(f + (matches.length > 1 ? " (ambiguous)" : "")); continue; }
    const buf = fs.readFileSync(path.join(DIR, f));
    const ext = sniffImage(buf);
    if (!ext || buf.length > 4 * 1024 * 1024) { bad.push(f); continue; }
    const name = `${randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), await trimTopWhite(buf, ext));
    await prisma.player.update({ where: { id: matches[0].id }, data: { photoUrl: `/api/uploads/${name}` } });
    ok++;
  }
  await prisma.auctionSession.update({ where: { id: auction.id }, data: { version: { increment: 1 } } });
  const withPhoto = await prisma.player.count({ where: { auctionId: auction.id, photoUrl: { not: null } } });
  console.log(`Matched and saved: ${ok} / ${files.length} files. Players with a photo: ${withPhoto} / ${players.length}`);
  if (unmatched.length) console.log("No matching player for:\n  " + unmatched.join("\n  "));
  if (bad.length) console.log("Not a valid image or over 4 MB:\n  " + bad.join("\n  "));
  const missing = players.filter((p) => !p.photoUrl && !files.some((f) => norm(f.replace(/\.[^.]+$/, "")) === norm(p.name)));
  if (missing.length) console.log(`Players still without a photo (${missing.length}): ` + missing.map((p) => p.name).join(", "));
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e.message); await prisma.$disconnect(); process.exit(1); });
