import * as XLSX from "xlsx";
import { prisma } from "./db";

const cr = (rupees: number | null | undefined) => (rupees === null || rupees === undefined ? "" : rupees);

export const REPORT_KINDS = ["purchased", "squads", "purse", "unsold", "history", "all"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export async function buildReport(auctionId: string, kind: ReportKind) {
  const a = await prisma.auctionSession.findUnique({
    where: { id: auctionId },
    include: {
      teams: { orderBy: { sortOrder: "asc" } },
      lots: { orderBy: { lotNumber: "asc" }, include: { player: true } },
    },
  });
  if (!a) return null;
  const teamName = new Map(a.teams.map((t) => [t.id, t.name]));
  const bidCounts = await prisma.bid.groupBy({ by: ["lotId"], where: { auctionId, voided: false }, _count: true });
  const bc = new Map(bidCounts.map((b) => [b.lotId, b._count]));

  const sheets: Record<string, Record<string, unknown>[]> = {};
  const purchased = a.lots.filter((l) => l.status === "SOLD");

  sheets["Purchased Players"] = purchased.map((l) => ({
    Lot: l.lotNumber, Player: l.player.name, Role: l.player.role ?? "", Nationality: l.player.nationality,
    Overseas: l.player.isOverseas ? "Yes" : "No", Category: l.player.category ?? "", Retained: l.retained ? "Yes" : "No",
    "Base Price (₹)": cr(l.player.basePrice), "Sold Price (₹)": cr(l.finalPrice), Team: teamName.get(l.soldTeamId ?? "") ?? "",
  }));

  sheets["Team Squads"] = a.teams.flatMap((t) =>
    purchased.filter((l) => l.soldTeamId === t.id).map((l) => ({
      Team: t.name, Player: l.player.name, Role: l.player.role ?? "", Nationality: l.player.nationality,
      Overseas: l.player.isOverseas ? "Yes" : "No", Retained: l.retained ? "Yes" : "No", "Price (₹)": cr(l.finalPrice),
    }))
  );

  sheets["Purse Summary"] = a.teams.map((t) => ({
    Team: t.name, Short: t.shortName, "Initial Purse (₹)": cr(t.initialPurse), "Total Spent (₹)": cr(t.spent),
    "Remaining (₹)": cr(t.initialPurse - t.spent), Players: t.playerCount, Indian: t.indianCount, Overseas: t.overseasCount,
    "Slots Left": t.squadCapacity - t.playerCount,
  }));

  sheets["Unsold Players"] = a.lots.filter((l) => l.status === "UNSOLD").map((l) => ({
    Lot: l.lotNumber, Player: l.player.name, Role: l.player.role ?? "", Nationality: l.player.nationality,
    Category: l.player.category ?? "", "Base Price (₹)": cr(l.player.basePrice),
  }));

  sheets["Auction History"] = a.lots.filter((l) => !l.retained && (l.status === "SOLD" || l.status === "UNSOLD")).map((l) => ({
    Lot: l.lotNumber, Player: l.player.name, Category: l.player.category ?? "", "Base Price (₹)": cr(l.player.basePrice),
    "Final Price (₹)": cr(l.finalPrice), Team: teamName.get(l.soldTeamId ?? "") ?? "", "Total Bids": bc.get(l.id) ?? 0,
    Status: l.status, "Decided At": l.decidedAt?.toISOString() ?? "",
  }));

  const pick: Record<Exclude<ReportKind, "all">, string[]> = {
    purchased: ["Purchased Players"], squads: ["Team Squads"], purse: ["Purse Summary"], unsold: ["Unsold Players"], history: ["Auction History"],
  };
  const names = kind === "all" ? Object.keys(sheets) : pick[kind];
  const wb = XLSX.utils.book_new();
  for (const n of names) {
    const rows = sheets[n];
    const ws = rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([["No data"]]);
    XLSX.utils.book_append_sheet(wb, ws, n.slice(0, 31));
  }
  return { buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer, name: `${a.name}-${kind}`.replace(/[^a-z0-9-]+/gi, "_") + ".xlsx" };
}
