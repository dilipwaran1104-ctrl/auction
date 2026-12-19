import { Prisma, PlayerRole } from "@prisma/client";
import { prisma } from "./db";
import { publishChange } from "./bus";
import { formatMoney } from "./money";
import {
  IncrementRule,
  validateBid,
  validateEligibility,
} from "./rules";

type Tx = Prisma.TransactionClient;

export class AuctionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const DEFAULT_TEAMS = [
  { name: "Chennai Super Kings", shortName: "CSK", color: "#f9cd05" },
  { name: "Mumbai Indians", shortName: "MI", color: "#1d6fd1" },
  { name: "Royal Challengers Bengaluru", shortName: "RCB", color: "#d9202a" },
  { name: "Kolkata Knight Riders", shortName: "KKR", color: "#6b3fa0" },
  { name: "Sunrisers Hyderabad", shortName: "SRH", color: "#f26522" },
  { name: "Rajasthan Royals", shortName: "RR", color: "#ea1a8e" },
  { name: "Delhi Capitals", shortName: "DC", color: "#2561ae" },
  { name: "Punjab Kings", shortName: "PBKS", color: "#d71920" },
  { name: "Gujarat Titans", shortName: "GT", color: "#1c9ad6" },
  { name: "Lucknow Super Giants", shortName: "LSG", color: "#00b2a9" },
];

type SessionRow = {
  id: string;
  name: string;
  status: "SETUP" | "LIVE" | "PAUSED" | "COMPLETED";
  currentLotId: string | null;
  biddingOpen: boolean;
  eventSeq: number;
  version: number;
};

export type ActionResult = { type: string; payload: Record<string, unknown> };

/**
 * Runs a state-changing auction action atomically.
 * - Locks the auction row (serialises every mutation for that auction).
 * - Idempotency: a repeated requestId is a no-op returning `duplicate: true`.
 * - Appends an ordered AuctionEvent and bumps `version` in the same transaction.
 */
export async function runAction(
  auctionId: string,
  actor: string,
  requestId: string | undefined,
  fn: (tx: Tx, s: SessionRow) => Promise<ActionResult>
): Promise<{ duplicate: boolean; result?: ActionResult }> {
  const out = await prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<SessionRow[]>`
        SELECT id, name, status, "currentLotId", "biddingOpen", "eventSeq", version
        FROM "AuctionSession" WHERE id = ${auctionId} FOR UPDATE`;
      const s = rows[0];
      if (!s) throw new AuctionError("Auction not found.", 404);

      if (requestId) {
        const dup = await tx.auctionEvent.findUnique({
          where: { auctionId_requestId: { auctionId, requestId } },
          select: { id: true },
        });
        if (dup) return { duplicate: true as const };
      }

      const result = await fn(tx, s);
      const seq = s.eventSeq + 1;
      await tx.auctionEvent.create({
        data: {
          auctionId,
          seq,
          type: result.type,
          actor,
          requestId: requestId ?? null,
          payload: result.payload as Prisma.InputJsonValue,
        },
      });
      await tx.auctionSession.update({
        where: { id: auctionId },
        data: { eventSeq: seq, version: { increment: 1 } },
      });
      return { duplicate: false as const, result };
    },
    { timeout: 20000, maxWait: 10000 }
  );
  if (!out.duplicate) publishChange(auctionId);
  return out;
}

const must = <T>(v: T | null | undefined, msg: string, status = 404): T => {
  if (v === null || v === undefined) throw new AuctionError(msg, status);
  return v;
};

async function getRules(tx: Tx, auctionId: string) {
  const st = must(await tx.auctionSettings.findUnique({ where: { auctionId } }), "Settings missing.");
  return { st, rules: st.incrementRules as unknown as IncrementRule[] };
}

// ---------------------------------------------------------------------------
// Auction lifecycle
// ---------------------------------------------------------------------------

export async function createAuction(input: {
  name: string;
  season: string;
  initialPurse: number; // rupees
  bidIncrement: number; // rupees; single-tier default, editable in Settings
  minSquad: number;
  maxSquad: number;
  overseasLimit: number;
  timerSeconds: number;
  actor: string;
}) {
  const auction = await prisma.$transaction(async (tx) => {
    const a = await tx.auctionSession.create({
      data: {
        name: input.name,
        season: input.season,
        settings: {
          create: {
            initialPurse: input.initialPurse,
            minSquad: input.minSquad,
            maxSquad: input.maxSquad,
            overseasLimit: input.overseasLimit,
            timerSeconds: input.timerSeconds,
            incrementRules: [{ upTo: null, step: input.bidIncrement }] as unknown as Prisma.InputJsonValue,
            basePriceCategories: [] as unknown as Prisma.InputJsonValue,
          },
        },
        teams: {
          create: DEFAULT_TEAMS.map((t, i) => ({
            ...t,
            initialPurse: input.initialPurse,
            squadCapacity: input.maxSquad,
            overseasLimit: input.overseasLimit,
            sortOrder: i,
          })),
        },
      },
    });
    await tx.auctionEvent.create({
      data: { auctionId: a.id, seq: 1, type: "AUCTION_CREATED", actor: input.actor, payload: { name: a.name } },
    });
    await tx.auctionSession.update({ where: { id: a.id }, data: { eventSeq: 1, version: 1 } });
    await tx.auditLog.create({ data: { actor: input.actor, action: "AUCTION_CREATED", detail: { id: a.id, name: a.name } } });
    return a;
  });
  return auction;
}

export async function setActiveDisplay(auctionId: string, actor: string) {
  await prisma.$transaction(async (tx) => {
    must(await tx.auctionSession.findUnique({ where: { id: auctionId } }), "Auction not found.");
    await tx.auctionSession.updateMany({ where: { isActiveDisplay: true }, data: { isActiveDisplay: false } });
    await tx.auctionSession.update({ where: { id: auctionId }, data: { isActiveDisplay: true, version: { increment: 1 } } });
    await tx.auditLog.create({ data: { actor, action: "SET_ACTIVE_DISPLAY", detail: { id: auctionId } } });
  });
  publishChange(auctionId);
}

export async function deleteAuction(auctionId: string, confirmName: string, actor: string) {
  const a = must(await prisma.auctionSession.findUnique({ where: { id: auctionId } }), "Auction not found.");
  if (a.status !== "SETUP") throw new AuctionError("Only auctions that have not started can be deleted. Use Reset instead.");
  if (confirmName !== a.name) throw new AuctionError("Confirmation name does not match.");
  await prisma.auctionSession.delete({ where: { id: auctionId } });
  await prisma.auditLog.create({ data: { actor, action: "AUCTION_DELETED", detail: { id: auctionId, name: a.name } } });
}

export const updateSettings = (
  auctionId: string,
  actor: string,
  requestId: string | undefined,
  d: {
    name: string;
    season: string;
    initialPurse: number;
    minSquad: number;
    maxSquad: number;
    overseasLimit: number;
    timerSeconds: number;
    incrementRules: IncrementRule[];
    basePriceCategories: { name: string; basePrice: number }[];
    retentionEnabled: boolean;
    rtmEnabled: boolean;
    roundNumber: number;
    roundNotes?: string | null;
  }
) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (d.minSquad > d.maxSquad) throw new AuctionError("Minimum squad size cannot exceed the maximum.");
    const structural = s.status === "SETUP";
    const cur = must(await tx.auctionSettings.findUnique({ where: { auctionId } }), "Settings missing.");
    if (!structural && (cur.initialPurse !== d.initialPurse || cur.maxSquad !== d.maxSquad || cur.overseasLimit !== d.overseasLimit)) {
      throw new AuctionError("Purse, squad size and overseas limit can only be changed before the auction starts.");
    }
    await tx.auctionSession.update({ where: { id: auctionId }, data: { name: d.name, season: d.season } });
    await tx.auctionSettings.update({
      where: { auctionId },
      data: {
        initialPurse: d.initialPurse,
        minSquad: d.minSquad,
        maxSquad: d.maxSquad,
        overseasLimit: d.overseasLimit,
        timerSeconds: d.timerSeconds,
        incrementRules: d.incrementRules as unknown as Prisma.InputJsonValue,
        basePriceCategories: d.basePriceCategories as unknown as Prisma.InputJsonValue,
        retentionEnabled: d.retentionEnabled,
        rtmEnabled: d.rtmEnabled,
        roundNumber: d.roundNumber,
        roundNotes: d.roundNotes ?? null,
      },
    });
    if (structural) {
      await tx.team.updateMany({
        where: { auctionId },
        data: { initialPurse: d.initialPurse, squadCapacity: d.maxSquad, overseasLimit: d.overseasLimit },
      });
    }
    return { type: "SETTINGS_UPDATED", payload: { name: d.name, season: d.season } };
  });

export const updateTeam = (
  auctionId: string,
  actor: string,
  requestId: string | undefined,
  d: {
    teamId: string;
    name?: string;
    shortName?: string;
    color?: string;
    logoUrl?: string | null;
    initialPurse?: number;
    squadCapacity?: number;
    overseasLimit?: number;
  }
) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    const team = must(await tx.team.findFirst({ where: { id: d.teamId, auctionId } }), "Team not found.");
    const structural = d.name !== undefined || d.shortName !== undefined || d.squadCapacity !== undefined || d.overseasLimit !== undefined;
    if (structural && s.status !== "SETUP") throw new AuctionError("Team name and squad rules can only be edited before the auction starts. The purse can be edited at any time.");
    // purse may be changed during the auction, but never below what the team has already spent
    if (d.initialPurse !== undefined && d.initialPurse < team.spent) {
      throw new AuctionError(`${team.name} has already spent ${formatMoney(team.spent)}; the purse cannot be set lower than that.`);
    }
    await tx.team.update({
      where: { id: team.id },
      data: {
        name: d.name,
        shortName: d.shortName,
        color: d.color,
        logoUrl: d.logoUrl,
        initialPurse: d.initialPurse,
        squadCapacity: d.squadCapacity,
        overseasLimit: d.overseasLimit,
      },
    });
    return { type: "TEAM_UPDATED", payload: { teamId: team.id, team: team.shortName, ...(d.initialPurse !== undefined && d.initialPurse !== team.initialPurse ? { purseFrom: team.initialPurse, purseTo: d.initialPurse } : {}) } };
  });

export const startAuction = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "SETUP") throw new AuctionError("Auction has already started.");
    const players = await tx.auctionPlayer.count({ where: { auctionId } });
    if (players === 0) throw new AuctionError("Add at least one player before starting the auction.");
    const zero = await tx.team.count({ where: { auctionId, initialPurse: { lte: 0 } } });
    if (zero > 0) throw new AuctionError("Every team needs an initial purse greater than zero.");
    await tx.auctionSession.update({ where: { id: auctionId }, data: { status: "LIVE" } });
    return { type: "AUCTION_STARTED", payload: { players } };
  });

export const pauseAuction = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError("Auction is not live.");
    await tx.auctionSession.update({ where: { id: auctionId }, data: { status: "PAUSED", biddingEndsAt: null } });
    return { type: "AUCTION_PAUSED", payload: {} };
  });

export const resumeAuction = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "PAUSED") throw new AuctionError("Auction is not paused.");
    const { st } = await getRules(tx, auctionId);
    await tx.auctionSession.update({
      where: { id: auctionId },
      data: {
        status: "LIVE",
        biddingEndsAt: s.biddingOpen && st.timerSeconds > 0 ? new Date(Date.now() + st.timerSeconds * 1000) : null,
      },
    });
    return { type: "AUCTION_RESUMED", payload: {} };
  });

export const completeAuction = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE" && s.status !== "PAUSED") throw new AuctionError("Auction is not running.");
    if (s.currentLotId) throw new AuctionError("Finish the current player (SOLD / UNSOLD) first.");
    await tx.auctionSession.update({ where: { id: auctionId }, data: { status: "COMPLETED", biddingOpen: false, biddingEndsAt: null } });
    return { type: "AUCTION_COMPLETED", payload: {} };
  });

export const resetAuction = (auctionId: string, actor: string, confirmName: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (confirmName !== s.name) throw new AuctionError("Confirmation name does not match the auction name.");
    await tx.bid.deleteMany({ where: { auctionId } });
    // retained captains / owners are part of the setup and survive a reset
    const kept = await tx.auctionPlayer.findMany({ where: { auctionId, retained: true }, include: { player: true } });
    await tx.teamSquad.deleteMany({ where: { auctionId, playerId: { notIn: kept.map((k) => k.playerId) } } });
    await tx.purseTransaction.deleteMany({ where: { auctionId, type: { not: "RETENTION" } } });
    await tx.auctionPlayer.updateMany({
      where: { auctionId, retained: false },
      data: { status: "UPCOMING", currentBid: null, currentTeamId: null, bidCount: 0, soldTeamId: null, finalPrice: null, decidedAt: null },
    });
    await tx.team.updateMany({ where: { auctionId }, data: { spent: 0, playerCount: 0, indianCount: 0, overseasCount: 0 } });
    for (const k of kept) {
      if (!k.soldTeamId) continue;
      await tx.team.update({
        where: { id: k.soldTeamId },
        data: { playerCount: { increment: 1 }, indianCount: { increment: k.player.isOverseas ? 0 : 1 }, overseasCount: { increment: k.player.isOverseas ? 1 : 0 } },
      });
    }
    await tx.auctionSession.update({
      where: { id: auctionId },
      data: { status: "SETUP", currentLotId: null, biddingOpen: false, biddingEndsAt: null },
    });
    await tx.auditLog.create({ data: { actor, action: "AUCTION_RESET", detail: { id: auctionId, name: s.name } } });
    return { type: "AUCTION_RESET", payload: {} };
  });

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

export type PlayerInput = {
  name: string;
  nationality: string;
  age?: number | null;
  role?: PlayerRole | null;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  basePrice: number;
  category?: string | null;
  isOverseas: boolean;
  photoUrl?: string | null;
};

export const addPlayer = (auctionId: string, actor: string, requestId: string | undefined, p: PlayerInput) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    const dup = await tx.player.findUnique({
      where: { auctionId_name_nationality: { auctionId, name: p.name, nationality: p.nationality } },
    });
    if (dup) throw new AuctionError(`Player "${p.name}" (${p.nationality}) already exists in this auction.`);
    const last = await tx.auctionPlayer.aggregate({ where: { auctionId }, _max: { lotNumber: true } });
    const player = await tx.player.create({
      data: {
        auctionId,
        ...p,
        lot: { create: { auctionId, lotNumber: (last._max.lotNumber ?? 0) + 1 } },
      },
    });
    return { type: "PLAYER_ADDED", payload: { playerId: player.id, name: player.name } };
  });

export const importPlayers = (auctionId: string, actor: string, requestId: string | undefined, rows: PlayerInput[]) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    const existing = await tx.player.findMany({ where: { auctionId }, select: { name: true, nationality: true } });
    const seen = new Set(existing.map((e) => `${e.name.toLowerCase()}|${e.nationality.toLowerCase()}`));
    const last = await tx.auctionPlayer.aggregate({ where: { auctionId }, _max: { lotNumber: true } });
    let lot = last._max.lotNumber ?? 0;
    let created = 0;
    const skipped: string[] = [];
    for (const r of rows) {
      const key = `${r.name.toLowerCase()}|${r.nationality.toLowerCase()}`;
      if (seen.has(key)) {
        skipped.push(r.name);
        continue;
      }
      seen.add(key);
      lot += 1;
      await tx.player.create({ data: { auctionId, ...r, lot: { create: { auctionId, lotNumber: lot } } } });
      created += 1;
    }
    return { type: "PLAYERS_IMPORTED", payload: { created, skipped: skipped.length } };
  });

export const updatePlayer = (
  auctionId: string,
  actor: string,
  requestId: string | undefined,
  playerId: string,
  p: PlayerInput
) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    const player = must(await tx.player.findFirst({ where: { id: playerId, auctionId }, include: { lot: true } }), "Player not found.");
    if (player.lot && player.lot.status !== "UPCOMING") {
      throw new AuctionError("Only players still waiting in the pool (Upcoming) can be edited.");
    }
    const dup = await tx.player.findFirst({
      where: { auctionId, name: p.name, nationality: p.nationality, NOT: { id: playerId } },
    });
    if (dup) throw new AuctionError(`Another player named "${p.name}" (${p.nationality}) already exists.`);
    await tx.player.update({ where: { id: playerId }, data: p });
    return { type: "PLAYER_UPDATED", payload: { playerId, name: p.name } };
  });

export const deletePlayer = (auctionId: string, actor: string, requestId: string | undefined, playerId: string) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    const player = must(await tx.player.findFirst({ where: { id: playerId, auctionId }, include: { lot: true } }), "Player not found.");
    if (player.lot && player.lot.status !== "UPCOMING") {
      throw new AuctionError("Only Upcoming players can be deleted.");
    }
    await tx.player.delete({ where: { id: playerId } });
    return { type: "PLAYER_DELETED", payload: { name: player.name } };
  });

// ---------------------------------------------------------------------------
// Live bidding
// ---------------------------------------------------------------------------

export const selectPlayer = (auctionId: string, actor: string, requestId: string | undefined, lotId: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError("Auction must be live to select a player.");
    const lot = must(await tx.auctionPlayer.findFirst({ where: { id: lotId, auctionId }, include: { player: true } }), "Player lot not found.");
    if (lot.status !== "UPCOMING" && lot.status !== "UNSOLD") {
      throw new AuctionError(`Player is already ${lot.status.toLowerCase().replace("_", " ")}.`);
    }
    if (s.currentLotId && s.currentLotId !== lotId) {
      const cur = await tx.auctionPlayer.findUnique({ where: { id: s.currentLotId } });
      if (cur && cur.bidCount > 0) throw new AuctionError("Finish the current player (SOLD / UNSOLD) before selecting another.");
      if (cur) {
        await tx.auctionPlayer.update({ where: { id: cur.id }, data: { status: "UPCOMING", currentBid: null, currentTeamId: null } });
      }
    }
    await tx.auctionPlayer.update({
      where: { id: lotId },
      data: { status: "IN_AUCTION", currentBid: null, currentTeamId: null, bidCount: 0 },
    });
    // a re-auctioned (previously UNSOLD) lot starts with a clean bid history
    await tx.bid.updateMany({ where: { lotId }, data: { voided: true } });
    // bidding opens as soon as the player is on the block (no separate "start" step)
    const { st } = await getRules(tx, auctionId);
    await tx.auctionSession.update({
      where: { id: auctionId },
      data: { tvTeamId: null, currentLotId: lotId, biddingOpen: true, biddingEndsAt: st.timerSeconds > 0 ? new Date(Date.now() + st.timerSeconds * 1000) : null },
    });
    return { type: "PLAYER_SELECTED", payload: { lotId, player: lot.player.name } };
  });

/** Takes the current player off the block (only before any bid) so the TV shows the logo screen. */
export const clearPlayer = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (!s.currentLotId) throw new AuctionError("No player is on the block.");
    const cur = must(await tx.auctionPlayer.findUnique({ where: { id: s.currentLotId } }), "Player lot not found.");
    if (cur.bidCount > 0) throw new AuctionError("This player already has bids. Mark SOLD / UNSOLD or withdraw the bids first.");
    await tx.auctionPlayer.update({ where: { id: cur.id }, data: { status: "UPCOMING", currentBid: null, currentTeamId: null } });
    await tx.auctionSession.update({ where: { id: auctionId }, data: { currentLotId: null, biddingOpen: false, biddingEndsAt: null } });
    return { type: "PLAYER_CLEARED", payload: { lotId: cur.id } };
  });

export const startBidding = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError("Auction must be live.");
    if (!s.currentLotId) throw new AuctionError("Select a player first.");
    if (s.biddingOpen) throw new AuctionError("Bidding is already open.");
    const { st } = await getRules(tx, auctionId);
    await tx.auctionSession.update({
      where: { id: auctionId },
      data: { biddingOpen: true, biddingEndsAt: st.timerSeconds > 0 ? new Date(Date.now() + st.timerSeconds * 1000) : null },
    });
    return { type: "BIDDING_STARTED", payload: { lotId: s.currentLotId } };
  });

export const placeBid = (
  auctionId: string,
  actor: string,
  requestId: string | undefined,
  teamId: string,
  amount: number
) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError(s.status === "PAUSED" ? "Auction is paused." : "Auction is not live.");
    if (!s.currentLotId || !s.biddingOpen) throw new AuctionError("Bidding is not open.");
    const lot = must(await tx.auctionPlayer.findUnique({ where: { id: s.currentLotId }, include: { player: true } }), "Lot missing.");
    const team = must(await tx.team.findFirst({ where: { id: teamId, auctionId } }), "Team not found.");
    const { rules } = await getRules(tx, auctionId);
    const err = validateBid({
      amount,
      basePrice: lot.player.basePrice,
      currentBid: lot.currentBid,
      currentTeamId: lot.currentTeamId,
      teamId,
      team,
      isOverseas: lot.player.isOverseas,
      rules,
    });
    if (err) throw new AuctionError(err);
    const maxSeq = await tx.bid.aggregate({ where: { lotId: lot.id }, _max: { seq: true } });
    await tx.bid.create({ data: { auctionId, lotId: lot.id, teamId, amount, seq: (maxSeq._max.seq ?? 0) + 1 } });
    await tx.auctionPlayer.update({
      where: { id: lot.id },
      data: { currentBid: amount, currentTeamId: teamId, bidCount: { increment: 1 } },
    });
    const { st } = await getRules(tx, auctionId);
    if (st.timerSeconds > 0) {
      await tx.auctionSession.update({ where: { id: auctionId }, data: { biddingEndsAt: new Date(Date.now() + st.timerSeconds * 1000) } });
    }
    return { type: "BID_PLACED", payload: { lotId: lot.id, player: lot.player.name, team: team.shortName, teamId, amount } };
  });

/** Withdraws the most recent bid on the current player (admin mis-entry). Keeps the voided row for audit. */
export const withdrawLastBid = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (!s.currentLotId) throw new AuctionError("No player in auction.");
    const last = await tx.bid.findFirst({ where: { lotId: s.currentLotId, voided: false }, orderBy: { seq: "desc" } });
    if (!last) throw new AuctionError("There are no bids to withdraw.");
    await tx.bid.update({ where: { id: last.id }, data: { voided: true } });
    const prev = await tx.bid.findFirst({ where: { lotId: s.currentLotId, voided: false }, orderBy: { seq: "desc" } });
    await tx.auctionPlayer.update({
      where: { id: s.currentLotId },
      data: { currentBid: prev?.amount ?? null, currentTeamId: prev?.teamId ?? null, bidCount: { decrement: 1 } },
    });
    return { type: "BID_WITHDRAWN", payload: { amount: last.amount, teamId: last.teamId } };
  });

export const markSold = (auctionId: string, actor: string, requestId: string | undefined, lotId: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError("Auction must be live to confirm a sale.");
    if (s.currentLotId !== lotId) throw new AuctionError("This player is not the one currently in auction.");
    const lot = must(await tx.auctionPlayer.findUnique({ where: { id: lotId }, include: { player: true } }), "Lot missing.");
    // 1. still available?
    if (lot.status !== "IN_AUCTION") throw new AuctionError(`Player is already ${lot.status}. Duplicate confirmation ignored.`, 409);
    const already = await tx.teamSquad.findUnique({ where: { playerId: lot.playerId } });
    if (already) throw new AuctionError("Player is already assigned to a squad.", 409);
    // 2/3. winner and amount come from the database, never the client
    if (lot.currentBid === null || !lot.currentTeamId) throw new AuctionError("No bids placed. Mark UNSOLD instead.");
    const team = must(await tx.team.findFirst({ where: { id: lot.currentTeamId, auctionId } }), "Winning team not found.");
    const price = lot.currentBid;
    const elig = validateEligibility(team, lot.player.isOverseas, price);
    if (elig) throw new AuctionError(elig);
    // 4. deduct purse (guarded update: cannot go negative even under concurrency)
    const upd = await tx.team.updateMany({
      where: { id: team.id, spent: { lte: team.initialPurse - price } },
      data: {
        spent: { increment: price },
        playerCount: { increment: 1 },
        indianCount: { increment: lot.player.isOverseas ? 0 : 1 },
        overseasCount: { increment: lot.player.isOverseas ? 1 : 0 },
      },
    });
    if (upd.count !== 1) throw new AuctionError("Insufficient purse.");
    // 5. squad
    await tx.teamSquad.create({ data: { auctionId, teamId: team.id, playerId: lot.playerId, price } });
    // 6. lot status
    await tx.auctionPlayer.update({
      where: { id: lotId },
      data: { status: "SOLD", soldTeamId: team.id, finalPrice: price, decidedAt: new Date() },
    });
    // 7. purse transaction
    await tx.purseTransaction.create({
      data: { auctionId, teamId: team.id, lotId, type: "PURCHASE", amount: price, balanceAfter: team.initialPurse - team.spent - price },
    });
    await tx.auctionSession.update({ where: { id: auctionId }, data: { currentLotId: null, biddingOpen: false, biddingEndsAt: null } });
    // 8. event is written by runAction in the same transaction
    return {
      type: "SOLD",
      payload: { lotId, playerId: lot.playerId, player: lot.player.name, teamId: team.id, team: team.name, teamShort: team.shortName, price },
    };
  });

export const markUnsold = (auctionId: string, actor: string, requestId: string | undefined, lotId: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE") throw new AuctionError("Auction must be live.");
    if (s.currentLotId !== lotId) throw new AuctionError("This player is not the one currently in auction.");
    const lot = must(await tx.auctionPlayer.findUnique({ where: { id: lotId }, include: { player: true } }), "Lot missing.");
    if (lot.status !== "IN_AUCTION") throw new AuctionError(`Player is already ${lot.status}.`, 409);
    if (lot.bidCount > 0) throw new AuctionError("Bids exist on this player. Mark SOLD, or withdraw the bids first.");
    await tx.auctionPlayer.update({ where: { id: lotId }, data: { status: "UNSOLD", decidedAt: new Date(), currentBid: null, currentTeamId: null } });
    await tx.auctionSession.update({ where: { id: auctionId }, data: { currentLotId: null, biddingOpen: false, biddingEndsAt: null } });
    return { type: "UNSOLD", payload: { lotId, playerId: lot.playerId, player: lot.player.name } };
  });

/**
 * Undo the most recent SOLD / UNSOLD decision. The player returns to the auction block with the
 * previous bids intact so the admin can correct the outcome. Purse and squad are fully restored.
 */
export const undoLast = (auctionId: string, actor: string, requestId?: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE" && s.status !== "PAUSED") throw new AuctionError("Undo is only available while the auction is running.");
    const events = await tx.auctionEvent.findMany({
      where: { auctionId, type: { in: ["SOLD", "UNSOLD", "UNDO"] } },
      orderBy: { seq: "desc" },
    });
    const undone = new Set<number>();
    let target: (typeof events)[number] | undefined;
    for (const e of events) {
      if (e.type === "UNDO") {
        undone.add((e.payload as { targetSeq: number }).targetSeq);
        continue;
      }
      if (!undone.has(e.seq)) {
        target = e;
        break;
      }
    }
    if (!target) throw new AuctionError("Nothing to undo.");
    const p = target.payload as { lotId: string; teamId?: string; price?: number };
    const lot = must(await tx.auctionPlayer.findUnique({ where: { id: p.lotId }, include: { player: true } }), "Lot missing.");

    if (s.currentLotId) {
      const cur = await tx.auctionPlayer.findUnique({ where: { id: s.currentLotId } });
      if (cur && cur.bidCount > 0) throw new AuctionError("Finish the current player before undoing the previous decision.");
      if (cur) await tx.auctionPlayer.update({ where: { id: cur.id }, data: { status: "UPCOMING", currentBid: null, currentTeamId: null } });
    }

    if (target.type === "SOLD") {
      if (lot.status !== "SOLD" || !p.teamId || p.price === undefined) throw new AuctionError("This sale can no longer be undone.");
      const team = must(await tx.team.findUnique({ where: { id: p.teamId } }), "Team missing.");
      await tx.team.update({
        where: { id: team.id },
        data: {
          spent: { decrement: p.price },
          playerCount: { decrement: 1 },
          indianCount: { decrement: lot.player.isOverseas ? 0 : 1 },
          overseasCount: { decrement: lot.player.isOverseas ? 1 : 0 },
        },
      });
      await tx.teamSquad.delete({ where: { playerId: lot.playerId } });
      await tx.purseTransaction.create({
        data: { auctionId, teamId: team.id, lotId: lot.id, type: "REFUND", amount: p.price, balanceAfter: team.initialPurse - team.spent + p.price },
      });
    } else if (lot.status !== "UNSOLD") {
      throw new AuctionError("This decision can no longer be undone.");
    }
    await tx.auctionPlayer.update({
      where: { id: lot.id },
      data: { status: "IN_AUCTION", soldTeamId: null, finalPrice: null, decidedAt: null },
    });
    await tx.auctionSession.update({
      where: { id: auctionId },
      data: { currentLotId: lot.id, biddingOpen: false, biddingEndsAt: null },
    });
    return { type: "UNDO", payload: { targetSeq: target.seq, targetType: target.type, player: lot.player.name, lotId: lot.id } };
  });

/**
 * Admin correction: turn any SOLD player back into UNSOLD (not only the latest sale).
 * The price is refunded to the team, the squad slot is released and the bids are voided.
 */
export const revertSale = (auctionId: string, actor: string, requestId: string | undefined, lotId: string) =>
  runAction(auctionId, actor, requestId, async (tx, s) => {
    if (s.status !== "LIVE" && s.status !== "PAUSED") throw new AuctionError("Sales can only be reverted while the auction is running.");
    const lot = must(await tx.auctionPlayer.findFirst({ where: { id: lotId, auctionId }, include: { player: true } }), "Player lot not found.");
    if (lot.retained) throw new AuctionError("Retained players are not part of the auction and cannot be made unsold.");
    if (lot.status !== "SOLD" || !lot.soldTeamId || lot.finalPrice === null) throw new AuctionError("This player is not sold.");
    const team = must(await tx.team.findUnique({ where: { id: lot.soldTeamId } }), "Team missing.");
    const price = lot.finalPrice;
    await tx.team.update({
      where: { id: team.id },
      data: {
        spent: { decrement: price },
        playerCount: { decrement: 1 },
        indianCount: { decrement: lot.player.isOverseas ? 0 : 1 },
        overseasCount: { decrement: lot.player.isOverseas ? 1 : 0 },
      },
    });
    await tx.teamSquad.delete({ where: { playerId: lot.playerId } });
    await tx.purseTransaction.create({
      data: { auctionId, teamId: team.id, lotId: lot.id, type: "REFUND", amount: price, balanceAfter: team.initialPurse - team.spent + price },
    });
    await tx.bid.updateMany({ where: { lotId }, data: { voided: true } });
    await tx.auctionPlayer.update({
      where: { id: lotId },
      data: { status: "UNSOLD", soldTeamId: null, finalPrice: null, currentBid: null, currentTeamId: null, bidCount: 0, decidedAt: new Date() },
    });
    // mark the original SOLD event as undone so "Undo last" never tries to reverse it again
    const sold = await tx.auctionEvent.findMany({ where: { auctionId, type: "SOLD", payload: { path: ["lotId"], equals: lotId } }, orderBy: { seq: "desc" }, take: 1 });
    return { type: "UNDO", payload: { targetSeq: sold[0]?.seq ?? -1, targetType: "SOLD", reverted: true, player: lot.player.name, lotId, teamId: team.id, price } };
  });

/** Admin puts a team's squad on the TV screen (null hides it). The TV itself is never interactive. */
export const showTeamOnTv = (auctionId: string, actor: string, requestId: string | undefined, teamId: string | null) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    let team: string | null = null;
    if (teamId) team = must(await tx.team.findFirst({ where: { id: teamId, auctionId } }), "Team not found.").shortName;
    await tx.auctionSession.update({ where: { id: auctionId }, data: { tvTeamId: teamId } });
    return { type: "TV_TEAM", payload: { teamId, team } };
  });

export type RetainedInput = { name: string; nationality?: string; photoUrl?: string | null; tag: string; teamId: string; price: number };

/**
 * Registers captains / owners that a team keeps before the auction at a fixed price.
 * They take a squad slot. The price is only recorded for display: the team's purse is NOT reduced
 * (the admin sets each team's purse already net of retention). They are not auction lots
 * (excluded from the sold / remaining counts) and cannot be sold or made unsold.
 */
export const retainPlayers = (auctionId: string, actor: string, requestId: string | undefined, items: RetainedInput[]) =>
  runAction(auctionId, actor, requestId, async (tx) => {
    const out: string[] = [];
    for (const it of items) {
      const nationality = it.nationality ?? "India";
      const team = must(await tx.team.findFirst({ where: { id: it.teamId, auctionId } }), "Team not found.");
      if (it.price <= 0) throw new AuctionError("Retention price must be positive.");
      if (team.playerCount >= team.squadCapacity) throw new AuctionError(`${team.name} squad is full.`);
      let name = it.name;
      if (await tx.player.findUnique({ where: { auctionId_name_nationality: { auctionId, name, nationality } } })) name = `${it.name} (${it.tag})`;
      const last = await tx.auctionPlayer.aggregate({ where: { auctionId }, _max: { lotNumber: true } });
      const player = await tx.player.create({
        data: { auctionId, name, nationality, role: null, basePrice: it.price, category: it.tag, isOverseas: false, photoUrl: it.photoUrl ?? null },
      });
      const lot = await tx.auctionPlayer.create({
        data: { auctionId, playerId: player.id, lotNumber: (last._max.lotNumber ?? 0) + 1, status: "SOLD", retained: true, soldTeamId: team.id, finalPrice: it.price, decidedAt: new Date() },
      });
      await tx.teamSquad.create({ data: { auctionId, teamId: team.id, playerId: player.id, price: it.price } });
      await tx.team.update({ where: { id: team.id }, data: { playerCount: { increment: 1 }, indianCount: { increment: 1 } } });
      await tx.purseTransaction.create({
        data: { auctionId, teamId: team.id, lotId: lot.id, type: "RETENTION", amount: it.price, balanceAfter: team.initialPurse - team.spent },
      });
      out.push(`${name} → ${team.shortName}`);
    }
    return { type: "PLAYERS_RETAINED", payload: { players: out } };
  });

export { formatMoney };
