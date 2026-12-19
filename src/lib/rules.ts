import { formatMoney } from "./money";

export type IncrementRule = { upTo: number | null; step: number }; // rupees

/** Minimum raise when the current bid is `current` rupees. */
export function incrementFor(current: number, rules: IncrementRule[]): number {
  for (const r of rules) {
    if (r.upTo === null || current < r.upTo) return r.step;
  }
  return rules.length ? rules[rules.length - 1].step : 5;
}

export type TeamForBid = {
  name: string;
  initialPurse: number;
  spent: number;
  squadCapacity: number;
  playerCount: number;
  overseasCount: number;
  overseasLimit: number;
};

export type BidCheckInput = {
  amount: number;
  basePrice: number;
  currentBid: number | null;
  currentTeamId: string | null;
  teamId: string;
  team: TeamForBid;
  isOverseas: boolean;
  rules: IncrementRule[];
};

/** Returns a human-readable error or null when the bid is valid. Pure function. */
export function validateBid(i: BidCheckInput): string | null {
  if (!Number.isInteger(i.amount) || i.amount <= 0) return "Enter a valid bid amount.";
  const eligibility = validateEligibility(i.team, i.isOverseas, i.amount);
  if (eligibility) return eligibility;

  if (i.currentBid === null) {
    if (i.amount < i.basePrice) {
      return `Opening bid cannot be lower than the base price (${formatMoney(i.basePrice)}).`;
    }
  } else {
    if (i.currentTeamId === i.teamId) {
      return `${i.team.name} already holds the highest bid.`;
    }
    if (i.amount <= i.currentBid) {
      return `Bid must be higher than the current bid (${formatMoney(i.currentBid)}).`;
    }
    const step = incrementFor(i.currentBid, i.rules);
    if (i.amount - i.currentBid < step) {
      return `Minimum raise is ${formatMoney(step)}. Next valid bid: ${formatMoney(i.currentBid + step)}.`;
    }
  }
  return null;
}

export function validateEligibility(team: TeamForBid, isOverseas: boolean, amount: number): string | null {
  const remaining = team.initialPurse - team.spent;
  if (amount > remaining) {
    return `${team.name} has only ${formatMoney(remaining)} left; cannot bid ${formatMoney(amount)}.`;
  }
  if (team.playerCount >= team.squadCapacity) {
    return `${team.name} squad is full (${team.playerCount}/${team.squadCapacity}).`;
  }
  if (isOverseas && team.overseasCount >= team.overseasLimit) {
    return `${team.name} has reached the overseas limit (${team.overseasLimit}).`;
  }
  return null;
}
