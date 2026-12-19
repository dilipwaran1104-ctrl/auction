import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import * as E from "@/lib/engine";

let auctionId: string;
const lots: Record<string, string> = {};
let teams: Record<string, string> = {};
const actor = "test";

async function player(name: string, opts: { base?: number; overseas?: boolean } = {}) {
  await E.addPlayer(auctionId, actor, undefined, {
    name, nationality: opts.overseas ? "Australia" : "India", role: "BATSMAN", basePrice: opts.base ?? 200, isOverseas: !!opts.overseas,
  });
  const l = await prisma.auctionPlayer.findFirstOrThrow({ where: { auctionId, player: { name } } });
  lots[name] = l.id;
}
const bid = (team: string, amount: number) => E.placeBid(auctionId, actor, undefined, teams[team], amount);
const reject = async (p: Promise<unknown>, re: RegExp) => { await expect(p).rejects.toThrow(re); };
const team = (s: string) => prisma.team.findUniqueOrThrow({ where: { id: teams[s] } });

beforeAll(async () => {
  const a = await E.createAuction({ name: "Test Auction", season: "T1", initialPurse: 12000, bidIncrement: 20, minSquad: 1, maxSquad: 3, overseasLimit: 1, timerSeconds: 0, actor });
  auctionId = a.id;
  const ts = await prisma.team.findMany({ where: { auctionId } });
  teams = Object.fromEntries(ts.map((t) => [t.shortName, t.id]));
  for (const n of ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"]) await player(n);
  await player("Oz One", { overseas: true });
  await player("Oz Two", { overseas: true });
  await E.startAuction(auctionId, actor);
});
afterAll(async () => {
  await prisma.auctionSession.delete({ where: { id: auctionId } });
  await prisma.$disconnect();
});

describe("setup", () => {
  it("creates the 10 default teams", () => expect(Object.keys(teams)).toHaveLength(10));
});

describe("bidding and sale", () => {
  it("sells with validation, purse deduction and squad assignment", async () => {
    await E.selectPlayer(auctionId, actor, undefined, lots.Alpha);
    expect((await prisma.auctionSession.findUniqueOrThrow({ where: { id: auctionId } })).biddingOpen).toBe(true); // opens on select
    await reject(bid("CSK", 100), /base price/);
    await bid("CSK", 200);
    await reject(bid("MI", 210), /Minimum raise/);
    await reject(bid("CSK", 240), /already holds/);
    await bid("MI", 220);
    await reject(bid("RCB", 20000), /left/);
    const r = await E.markSold(auctionId, actor, "sold-1-req-id", lots.Alpha);
    expect(r.duplicate).toBe(false);
    const mi = await team("MI");
    expect(mi.spent).toBe(220);
    expect(mi.playerCount).toBe(1);
    expect((await team("CSK")).spent).toBe(0); // bidding alone never deducts
    expect(await prisma.teamSquad.count({ where: { auctionId, teamId: teams.MI } })).toBe(1);
    expect(await prisma.purseTransaction.count({ where: { auctionId, type: "PURCHASE" } })).toBe(1);
  });

  it("ignores replayed requests and rejects a second SOLD", async () => {
    const dup = await E.markSold(auctionId, actor, "sold-1-req-id", lots.Alpha);
    expect(dup.duplicate).toBe(true);
    await reject(E.markSold(auctionId, actor, "other-request-id", lots.Alpha), /not the one currently|already/);
    expect((await team("MI")).spent).toBe(220);
  });

  it("concurrent SOLD confirmations apply exactly once", async () => {
    await E.selectPlayer(auctionId, actor, undefined, lots.Bravo);
    await bid("DC", 200);
    const res = await Promise.allSettled([1, 2, 3, 4].map((i) => E.markSold(auctionId, actor, `race-${i}-xxxxxxxx`, lots.Bravo)));
    expect(res.filter((x) => x.status === "fulfilled" && !x.value.duplicate)).toHaveLength(1);
    expect((await team("DC")).spent).toBe(200);
    const pid = (await prisma.auctionPlayer.findUniqueOrThrow({ where: { id: lots.Bravo } })).playerId;
    expect(await prisma.teamSquad.count({ where: { playerId: pid } })).toBe(1);
  });

  it("UNSOLD deducts nothing and keeps history", async () => {
    await E.selectPlayer(auctionId, actor, undefined, lots.Charlie);
    await E.markUnsold(auctionId, actor, undefined, lots.Charlie);
    const l = await prisma.auctionPlayer.findUniqueOrThrow({ where: { id: lots.Charlie } });
    expect(l.status).toBe("UNSOLD");
    expect(await prisma.auctionEvent.count({ where: { auctionId, type: "UNSOLD" } })).toBe(1);
  });

  it("pause blocks bids", async () => {
    await E.selectPlayer(auctionId, actor, undefined, lots.Delta);
    await E.pauseAuction(auctionId, actor);
    await reject(bid("CSK", 200), /paused/);
    await E.resumeAuction(auctionId, actor);
    await bid("CSK", 200);
    await E.markSold(auctionId, actor, undefined, lots.Delta);
  });

  it("enforces squad capacity", async () => {
    for (const n of ["Echo", "Foxtrot"]) {
      await E.selectPlayer(auctionId, actor, undefined, lots[n]);
      await bid("CSK", 200);
      await E.markSold(auctionId, actor, undefined, lots[n]);
    }
    await E.selectPlayer(auctionId, actor, undefined, lots["Oz One"]);
    await reject(bid("CSK", 200), /squad is full/);
  });

  it("enforces the overseas limit", async () => {
    await bid("KKR", 200);
    await E.markSold(auctionId, actor, undefined, lots["Oz One"]);
    await E.selectPlayer(auctionId, actor, undefined, lots["Oz Two"]);
    await reject(bid("KKR", 200), /overseas limit/);
    await bid("RR", 200);
  });

  it("withdraws a bid and undoes a sale, restoring purse and squad", async () => {
    await bid("SRH", 220);
    await E.withdrawLastBid(auctionId, actor);
    expect((await prisma.auctionPlayer.findUniqueOrThrow({ where: { id: lots["Oz Two"] } })).currentTeamId).toBe(teams.RR);
    await E.markSold(auctionId, actor, undefined, lots["Oz Two"]);
    expect((await team("RR")).spent).toBe(200);
    await E.undoLast(auctionId, actor);
    const rr = await team("RR");
    expect(rr.spent).toBe(0);
    expect(rr.playerCount).toBe(0);
    expect(rr.overseasCount).toBe(0);
    expect(await prisma.purseTransaction.count({ where: { auctionId, type: "REFUND" } })).toBe(1);
    expect(await prisma.auctionEvent.count({ where: { auctionId, type: "UNDO" } })).toBe(1);
    const lot = await prisma.auctionPlayer.findUniqueOrThrow({ where: { id: lots["Oz Two"] } });
    expect(lot.status).toBe("IN_AUCTION");
    expect(lot.currentTeamId).toBe(teams.RR);
  });

  it("reverts an earlier sale to UNSOLD with a full refund", async () => {
    expect((await team("MI")).spent).toBe(220);
    await E.revertSale(auctionId, actor, undefined, lots.Alpha);
    const mi = await team("MI");
    expect(mi.spent).toBe(0);
    expect(mi.playerCount).toBe(0);
    const lot = await prisma.auctionPlayer.findUniqueOrThrow({ where: { id: lots.Alpha } });
    expect(lot.status).toBe("UNSOLD");
    expect(lot.soldTeamId).toBeNull();
    expect(lot.finalPrice).toBeNull();
    const pid = lot.playerId;
    expect(await prisma.teamSquad.count({ where: { playerId: pid } })).toBe(0);
    await reject(E.revertSale(auctionId, actor, undefined, lots.Alpha), /not sold/);
  });

  it("keeps event sequence gap-free and ordered", async () => {
    const ev = await prisma.auctionEvent.findMany({ where: { auctionId }, orderBy: { seq: "asc" } });
    ev.forEach((e, i) => expect(e.seq).toBe(i + 1));
  });

  it("never lets purse go negative at DB level", async () => {
    await expect(prisma.$executeRaw`UPDATE "Team" SET spent = "initialPurse" + 1 WHERE id = ${teams.MI}`).rejects.toThrow();
  });

  it("reset requires matching name and restores everything", async () => {
    await reject(E.resetAuction(auctionId, actor, "wrong"), /does not match/);
    await E.resetAuction(auctionId, actor, "Test Auction");
    expect((await team("DC")).spent).toBe(0);
    expect(await prisma.teamSquad.count({ where: { auctionId } })).toBe(0);
    expect((await prisma.auctionSession.findUniqueOrThrow({ where: { id: auctionId } })).status).toBe("SETUP");
  });

  it("isolates auctions from each other", async () => {
    const b = await E.createAuction({ name: "Other", season: "T2", initialPurse: 5000, bidIncrement: 20, minSquad: 1, maxSquad: 5, overseasLimit: 2, timerSeconds: 0, actor });
    expect(await prisma.team.count({ where: { auctionId: b.id } })).toBe(10);
    await expect(E.placeBid(b.id, actor, undefined, teams.CSK, 200)).rejects.toThrow();
    await prisma.auctionSession.delete({ where: { id: b.id } });
  });
});
