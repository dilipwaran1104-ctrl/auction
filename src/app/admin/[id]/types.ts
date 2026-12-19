import type { AdminState } from "@/lib/snapshot";

// JSON-serialised form of the admin state (dates become strings).
export type AState = Omit<AdminState, "createdAt" | "updatedAt" | "biddingEndsAt" | "events" | "lots" | "currentBids"> & {
  biddingEndsAt: string | null;
  events: { id: string; seq: number; type: string; actor: string; payload: Record<string, unknown>; createdAt: string }[];
  lots: (Omit<AdminState["lots"][number], "decidedAt"> & { decidedAt: string | null })[];
  currentBids: { id: string; teamId: string; amount: number; seq: number; voided: boolean; createdAt: string }[];
};
export type Lot = AState["lots"][number];
export type TeamRow = AState["teams"][number];

export type Act = (body: Record<string, unknown>, okMsg?: string) => Promise<boolean>;
export type TabProps = { s: AState; act: Act; flash: (msg: string, kind?: "ok" | "err") => void };

export const ROLES = [
  { v: "BATSMAN", l: "Batsman" },
  { v: "BOWLER", l: "Bowler" },
  { v: "ALL_ROUNDER", l: "All-rounder" },
  { v: "WICKETKEEPER", l: "Wicketkeeper" },
] as const;
export const roleLabel = (v: string | null | undefined) => (v ? (ROLES.find((r) => r.v === v)?.l ?? v) : "");
