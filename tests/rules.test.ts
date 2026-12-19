import { describe, it, expect } from "vitest";
import { validateBid, incrementFor } from "@/lib/rules";
import { formatMoney } from "@/lib/money";

const DEFAULT_INCREMENT_RULES = [
  { upTo: 100, step: 5 },
  { upTo: 200, step: 10 },
  { upTo: 500, step: 20 },
  { upTo: null, step: 25 },
];

const team = { name: "CSK", initialPurse: 12000, spent: 3000, squadCapacity: 25, playerCount: 10, overseasCount: 3, overseasLimit: 8 };
const base = { basePrice: 200, currentBid: null, currentTeamId: null, teamId: "a", team, isOverseas: false, rules: DEFAULT_INCREMENT_RULES };

describe("money", () => {
  it("formats rupees, lakhs and crores", () => {
    expect(formatMoney(200)).toBe("₹200");
    expect(formatMoney(4500)).toBe("₹4,500");
    expect(formatMoney(250000)).toBe("₹2.5 L");
    expect(formatMoney(22000000)).toBe("₹2.2 Cr");
    expect(formatMoney(1200000000)).toBe("₹120 Cr");
    expect(formatMoney(null)).toBe("—");
  });
});

describe("increments", () => {
  it("steps by tier", () => {
    expect(incrementFor(50, DEFAULT_INCREMENT_RULES)).toBe(5);
    expect(incrementFor(200, DEFAULT_INCREMENT_RULES)).toBe(20);
    expect(incrementFor(900, DEFAULT_INCREMENT_RULES)).toBe(25);
  });
});

describe("validateBid", () => {
  it("rejects below base price", () => expect(validateBid({ ...base, amount: 150 })).toMatch(/base price/));
  it("accepts opening bid at base", () => expect(validateBid({ ...base, amount: 200 })).toBeNull());
  it("rejects bid not above current", () => expect(validateBid({ ...base, currentBid: 200, currentTeamId: "b", amount: 200 })).toMatch(/higher/));
  it("rejects bad increment", () => expect(validateBid({ ...base, currentBid: 200, currentTeamId: "b", amount: 210 })).toMatch(/Minimum raise/));
  it("accepts valid raise (200 -> 220)", () => expect(validateBid({ ...base, currentBid: 200, currentTeamId: "b", amount: 220 })).toBeNull());
  it("rejects same team re-bidding", () => expect(validateBid({ ...base, currentBid: 200, currentTeamId: "a", amount: 220 })).toMatch(/already holds/));
  it("rejects over purse", () => expect(validateBid({ ...base, amount: 9500 })).toMatch(/left/));
  it("rejects full squad", () => expect(validateBid({ ...base, amount: 200, team: { ...team, playerCount: 25 } })).toMatch(/full/));
  it("rejects overseas over limit", () => expect(validateBid({ ...base, amount: 200, isOverseas: true, team: { ...team, overseasCount: 8 } })).toMatch(/overseas/));
});
