import { prisma } from "./db";
import type { IncrementRule } from "./rules";

/** Pick which auction the public screen shows: explicit id, else the one flagged active, else newest. */
export async function resolvePublicAuctionId(id?: string | null): Promise<string | null> {
  if (id) {
    const a = await prisma.auctionSession.findUnique({ where: { id }, select: { id: true } });
    return a?.id ?? null;
  }
  const active = await prisma.auctionSession.findFirst({ where: { isActiveDisplay: true }, select: { id: true } });
  if (active) return active.id;
  const latest = await prisma.auctionSession.findFirst({ orderBy: { createdAt: "desc" }, select: { id: true } });
  return latest?.id ?? null;
}

/** Read-only, sanitised view for the audience screen. Contains no admin-only data. */
export async function publicSnapshot(auctionId: string) {
  const a = await prisma.auctionSession.findUnique({
    where: { id: auctionId },
    include: { settings: true, teams: { orderBy: { sortOrder: "asc" } } },
  });
  if (!a) return null;

  const [counts, lot, lastDecision, squadRows, retainedLots] = await Promise.all([
    prisma.auctionPlayer.groupBy({ by: ["status"], where: { auctionId, retained: false }, _count: true }),
    a.currentLotId
      ? prisma.auctionPlayer.findUnique({
          where: { id: a.currentLotId },
          include: {
            player: true,
            bids: { where: { voided: false }, orderBy: { seq: "desc" }, take: 5, include: { team: true } },
          },
        })
      : null,
    prisma.auctionEvent.findFirst({ where: { auctionId, type: { in: ["SOLD", "UNSOLD", "UNDO"] } }, orderBy: { seq: "desc" } }),
    prisma.teamSquad.findMany({ where: { auctionId }, orderBy: { createdAt: "asc" }, include: { player: true } }),
    prisma.auctionPlayer.findMany({ where: { auctionId, retained: true }, select: { playerId: true } }),
  ]);
  const retainedIds = new Set(retainedLots.map((r) => r.playerId));
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count])) as Record<string, number>;
  const sold = c.SOLD ?? 0;
  const unsold = c.UNSOLD ?? 0;
  const total = (c.UPCOMING ?? 0) + (c.IN_AUCTION ?? 0) + sold + unsold;
  const teamById = new Map(a.teams.map((t) => [t.id, t]));

  let lastResult: null | Record<string, unknown> = null;
  if (lastDecision && lastDecision.type !== "UNDO") {
    const p = lastDecision.payload as { lotId: string; player: string; teamId?: string; price?: number };
    const lotRow = await prisma.auctionPlayer.findUnique({ where: { id: p.lotId }, include: { player: true } });
    const t = p.teamId ? teamById.get(p.teamId) : undefined;
    lastResult = {
      seq: lastDecision.seq,
      type: lastDecision.type,
      at: lastDecision.createdAt.toISOString(),
      playerName: p.player,
      photoUrl: lotRow?.player.photoUrl ?? null,
      price: p.price ?? null,
      team: t ? { name: t.name, shortName: t.shortName, color: t.color, logoUrl: t.logoUrl } : null,
    };
  }

  const publicTeam = (id: string | null | undefined) => {
    const t = id ? teamById.get(id) : undefined;
    return t ? { id: t.id, name: t.name, shortName: t.shortName, color: t.color, logoUrl: t.logoUrl } : null;
  };

  let currentLot = null;
  if (lot) {
    const [highest, previous] = lot.bids;
    currentLot = {
      lotNumber: lot.lotNumber,
      player: {
        name: lot.player.name,
        photoUrl: lot.player.photoUrl,
        role: lot.player.role,
        nationality: lot.player.nationality,
        age: lot.player.age,
        battingStyle: lot.player.battingStyle,
        bowlingStyle: lot.player.bowlingStyle,
        category: lot.player.category,
        isOverseas: lot.player.isOverseas,
        basePrice: lot.player.basePrice,
      },
      currentBid: lot.currentBid,
      currentTeam: publicTeam(lot.currentTeamId),
      previousBid: previous ? { amount: previous.amount, team: publicTeam(previous.teamId) } : null,
      bidCount: lot.bidCount,
      recentBids: lot.bids.map((b) => ({ amount: b.amount, team: publicTeam(b.teamId), seq: b.seq })),
      _top: highest?.amount ?? null,
    };
  }

  return {
    auction: {
      id: a.id,
      name: a.name,
      season: a.season,
      status: a.status,
      tvTeamId: a.tvTeamId,
      version: a.version,
      biddingOpen: a.biddingOpen,
      biddingEndsAt: a.biddingEndsAt?.toISOString() ?? null,
      timerSeconds: a.settings?.timerSeconds ?? 0,
    },
    stats: { total, sold, unsold, remaining: (c.UPCOMING ?? 0) + (c.IN_AUCTION ?? 0) },
    currentLot,
    lastResult,
    teams: a.teams.map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      color: t.color,
      logoUrl: t.logoUrl,
      initialPurse: t.initialPurse,
      spent: t.spent,
      remaining: t.initialPurse - t.spent,
      playerCount: t.playerCount,
      overseasCount: t.overseasCount,
      squadCapacity: t.squadCapacity,
      slotsRemaining: t.squadCapacity - t.playerCount,
      retainedCount: squadRows.filter((q) => q.teamId === t.id && retainedIds.has(q.playerId)).length,
      squad: squadRows
        .filter((q) => q.teamId === t.id)
        .map((q) => ({ playerName: q.player.name, photoUrl: q.player.photoUrl, role: q.player.role, price: q.price, retained: retainedIds.has(q.playerId), tag: retainedIds.has(q.playerId) ? q.player.category : null }))
        // captain first, then other retained players (owners), then players bought in the auction
        .sort((x, y) => rank(x) - rank(y)),
    })),
    serverTime: new Date().toISOString(),
  };
}

const rank = (q: { retained: boolean; tag: string | null }) => (q.retained ? (q.tag === "Captain" ? 0 : 1) : 2);

export type PublicSnapshot = NonNullable<Awaited<ReturnType<typeof publicSnapshot>>>;

/** Full state for the admin console. */
export async function adminState(auctionId: string) {
  const a = await prisma.auctionSession.findUnique({
    where: { id: auctionId },
    include: {
      settings: true,
      teams: { orderBy: { sortOrder: "asc" } },
      lots: { orderBy: { lotNumber: "asc" }, include: { player: true } },
      squads: { include: { player: true } },
    },
  });
  if (!a) return null;
  const events = await prisma.auctionEvent.findMany({ where: { auctionId }, orderBy: { seq: "desc" }, take: 100 });
  const bids = a.currentLotId
    ? await prisma.bid.findMany({ where: { lotId: a.currentLotId }, orderBy: { seq: "desc" }, take: 50 })
    : [];
  const { lots, squads, ...rest } = a;
  return {
    ...rest,
    incrementRules: (a.settings?.incrementRules ?? []) as unknown as IncrementRule[],
    lots: lots.map((l) => ({
      id: l.id,
      lotNumber: l.lotNumber,
      status: l.status,
      currentBid: l.currentBid,
      currentTeamId: l.currentTeamId,
      bidCount: l.bidCount,
      soldTeamId: l.soldTeamId,
      finalPrice: l.finalPrice,
      retained: l.retained,
      decidedAt: l.decidedAt,
      player: l.player,
    })),
    squads: squads.map((s) => ({ retained: lots.some((l) => l.playerId === s.playerId && l.retained), teamId: s.teamId, playerId: s.playerId, price: s.price, playerName: s.player.name, photoUrl: s.player.photoUrl, role: s.player.role, isOverseas: s.player.isOverseas })),
    events,
    currentBids: bids,
  };
}
export type AdminState = NonNullable<Awaited<ReturnType<typeof adminState>>>;
