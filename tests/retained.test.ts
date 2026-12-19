import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import * as E from "@/lib/engine";
import { publicSnapshot } from "@/lib/snapshot";

let id: string;
let teamId: string;
beforeAll(async () => {
  const a = await E.createAuction({ name: "Retain Test", season: "T", initialPurse: 4500, bidIncrement: 100, minSquad: 1, maxSquad: 8, overseasLimit: 0, timerSeconds: 0, actor: "t" });
  id = a.id;
  teamId = (await prisma.team.findFirstOrThrow({ where: { auctionId: id }, orderBy: { sortOrder: "asc" } })).id;
  await E.addPlayer(id, "t", undefined, { name: "Pool One", nationality: "India", basePrice: 200, isOverseas: false });
  await E.addPlayer(id, "t", undefined, { name: "Gokul", nationality: "India", basePrice: 200, isOverseas: false });
});
afterAll(async () => { await prisma.auctionSession.delete({ where: { id } }); await prisma.$disconnect(); });

describe("retained players", () => {
  it("uses a slot but leaves the purse alone, is not counted as sold, and survives a reset", async () => {
    await E.retainPlayers(id, "t", undefined, [
      { name: "Gokul", tag: "Captain", teamId, price: 500 },
      { name: "Boss", tag: "Owner", teamId, price: 500 },
    ]);
    const t = await prisma.team.findUniqueOrThrow({ where: { id: teamId } });
    expect(t.spent).toBe(0);
    expect(t.playerCount).toBe(2);
    expect((await prisma.player.findMany({ where: { auctionId: id }, select: { name: true } })).map((p) => p.name)).toContain("Gokul (Captain)");
    await E.startAuction(id, "t");
    const snap = await publicSnapshot(id);
    expect(snap!.stats).toMatchObject({ sold: 0, remaining: 2 });
    const team = snap!.teams.find((x) => x.id === teamId)!;
    expect(team.retainedCount).toBe(2);
    expect(team.slotsRemaining).toBe(6);
    expect(team.squad.every((q) => q.retained)).toBe(true);
    const lot = await prisma.auctionPlayer.findFirstOrThrow({ where: { auctionId: id, retained: true } });
    await expect(E.revertSale(id, "t", undefined, lot.id)).rejects.toThrow(/Retained/);
    await E.resetAuction(id, "t", "Retain Test");
    const after = await prisma.team.findUniqueOrThrow({ where: { id: teamId } });
    expect(after.spent).toBe(0);
    expect(after.playerCount).toBe(2);
    expect(await prisma.teamSquad.count({ where: { auctionId: id } })).toBe(2);
  });
});
