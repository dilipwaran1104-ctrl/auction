import { z } from "zod";
import { MAX_AMOUNT } from "./money";

export const roleEnum = z.enum(["BATSMAN", "BOWLER", "ALL_ROUNDER", "WICKETKEEPER"]);
const lakh = z.number().int().min(0).max(MAX_AMOUNT); // amounts are whole rupees

export const playerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  nationality: z.string().trim().min(1).max(60),
  age: z.number().int().min(14).max(60).nullable().optional(),
  role: roleEnum.nullable().optional(),
  battingStyle: z.string().trim().max(60).nullable().optional(),
  bowlingStyle: z.string().trim().max(60).nullable().optional(),
  basePrice: lakh.min(1),
  category: z.string().trim().max(60).nullable().optional(),
  isOverseas: z.boolean(),
  photoUrl: z.string().max(300).nullable().optional(),
});

export const createAuctionSchema = z.object({
  name: z.string().trim().min(2).max(120),
  season: z.string().trim().min(1).max(30),
  initialPurse: lakh.min(1),
  bidIncrement: lakh.min(1),
  minSquad: z.number().int().min(1).max(50),
  maxSquad: z.number().int().min(1).max(50),
  overseasLimit: z.number().int().min(0).max(50),
  timerSeconds: z.number().int().min(0).max(600),
});

const settingsSchema = createAuctionSchema.omit({ bidIncrement: true }).extend({
  incrementRules: z
    .array(z.object({ upTo: z.number().int().positive().nullable(), step: z.number().int().positive() }))
    .min(1),
  basePriceCategories: z.array(z.object({ name: z.string().trim().min(1).max(40), basePrice: lakh.min(1) })),
  retentionEnabled: z.boolean(),
  rtmEnabled: z.boolean(),
  roundNumber: z.number().int().min(1).max(20),
  roundNotes: z.string().max(500).nullable().optional(),
});

const rid = z.string().min(8).max(100).optional();
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("updateSettings"), requestId: rid, data: settingsSchema }),
  z.object({
    type: z.literal("updateTeam"),
    requestId: rid,
    data: z.object({
      teamId: z.string(),
      name: z.string().trim().min(2).max(80).optional(),
      shortName: z.string().trim().min(2).max(6).toUpperCase().optional(),
      color: hex.optional(),
      logoUrl: z.string().max(300).nullable().optional(),
      initialPurse: lakh.min(1).optional(),
      squadCapacity: z.number().int().min(1).max(50).optional(),
      overseasLimit: z.number().int().min(0).max(50).optional(),
    }),
  }),
  z.object({ type: z.literal("addPlayer"), requestId: rid, data: playerSchema }),
  z.object({ type: z.literal("updatePlayer"), requestId: rid, playerId: z.string(), data: playerSchema }),
  z.object({ type: z.literal("deletePlayer"), requestId: rid, playerId: z.string() }),
  z.object({ type: z.literal("start"), requestId: rid }),
  z.object({ type: z.literal("pause"), requestId: rid }),
  z.object({ type: z.literal("resume"), requestId: rid }),
  z.object({ type: z.literal("complete"), requestId: rid }),
  z.object({ type: z.literal("selectPlayer"), requestId: rid, lotId: z.string() }),
  z.object({ type: z.literal("clearPlayer"), requestId: rid }),
  z.object({ type: z.literal("startBidding"), requestId: rid }),
  z.object({ type: z.literal("placeBid"), requestId: rid, teamId: z.string(), amount: z.number().int().positive().max(1_000_000) }),
  z.object({ type: z.literal("withdrawBid"), requestId: rid }),
  z.object({ type: z.literal("sold"), requestId: rid, lotId: z.string() }),
  z.object({ type: z.literal("unsold"), requestId: rid, lotId: z.string() }),
  z.object({ type: z.literal("undo"), requestId: rid }),
  z.object({ type: z.literal("showTeamOnTv"), requestId: rid, teamId: z.string().nullable() }),
  z.object({ type: z.literal("revertSale"), requestId: rid, lotId: z.string() }),
  z.object({ type: z.literal("reset"), requestId: rid, confirmName: z.string(), password: z.string() }),
  z.object({ type: z.literal("setActiveDisplay") }),
  z.object({ type: z.literal("deleteAuction"), confirmName: z.string() }),
]);
export type Action = z.infer<typeof actionSchema>;
