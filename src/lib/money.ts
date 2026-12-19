// All amounts are stored as integer RUPEES. (Postgres Int caps a single amount at about ₹214 Cr.)
export const MAX_AMOUNT = 2_000_000_000;
const LAKH = 100_000;
const CRORE = 10_000_000;

const trim = (n: number) => n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");

/** 200 -> "₹200", 4500 -> "₹4,500", 250000 -> "₹2.5 L", 22000000 -> "₹2.2 Cr" */
export function formatMoney(rupees: number | null | undefined): string {
  if (rupees === null || rupees === undefined) return "—";
  if (rupees >= CRORE) return `₹${trim(rupees / CRORE)} Cr`;
  if (rupees >= LAKH) return `₹${trim(rupees / LAKH)} L`;
  return `₹${rupees.toLocaleString("en-IN")}`;
}
