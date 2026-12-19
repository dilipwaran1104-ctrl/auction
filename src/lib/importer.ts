import * as XLSX from "xlsx";
import { playerSchema } from "./schemas";
import type { PlayerInput } from "./engine";

const ROLE_MAP: Record<string, NonNullable<PlayerInput["role"]>> = {
  batsman: "BATSMAN", batter: "BATSMAN", bat: "BATSMAN",
  bowler: "BOWLER", bowl: "BOWLER",
  "all-rounder": "ALL_ROUNDER", allrounder: "ALL_ROUNDER", "all rounder": "ALL_ROUNDER", ar: "ALL_ROUNDER", all_rounder: "ALL_ROUNDER",
  wicketkeeper: "WICKETKEEPER", "wicket-keeper": "WICKETKEEPER", "wicket keeper": "WICKETKEEPER", wk: "WICKETKEEPER", keeper: "WICKETKEEPER",
};

const norm = (k: string) => k.toLowerCase().replace(/[^a-z]/g, "");
const ALIASES: Record<string, string> = {
  name: "name", playername: "name",
  nationality: "nationality", country: "nationality",
  age: "age",
  role: "role", playerrole: "role",
  battingstyle: "battingStyle", batting: "battingStyle",
  bowlingstyle: "bowlingStyle", bowling: "bowlingStyle",
  baseprice: "base", baseprices: "base", baseamount: "base", price: "base",
  category: "category",
  overseas: "overseas", indianoverseas: "overseas", type: "overseas",
  photo: "photoUrl", photourl: "photoUrl", image: "photoUrl",
};

export type ImportReport = {
  valid: PlayerInput[];
  errors: { row: number; message: string }[];
  duplicatesInFile: { row: number; name: string }[];
};

export function parsePlayerSheet(buf: Buffer): ImportReport {
  const wb = XLSX.read(buf, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return { valid: [], errors: [{ row: 0, message: "The file has no sheets." }], duplicatesInFile: [] };
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  const report: ImportReport = { valid: [], errors: [], duplicatesInFile: [] };
  const seen = new Set<string>();
  if (rows.length > 2000) {
    report.errors.push({ row: 0, message: "Too many rows (max 2000 per import)." });
    return report;
  }

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2; // header is row 1
    const r: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = ALIASES[norm(k)];
      if (key) r[key] = String(v).trim();
    }
    if (!Object.values(r).some(Boolean)) return; // blank row

    const roleKey = (r.role ?? "").toLowerCase();
    const role = roleKey ? ROLE_MAP[roleKey] : null; // blank role is allowed
    const base = Number((r.base ?? "").replace(/,/g, ""));
    const nationality = r.nationality || "India";
    const overseasRaw = (r.overseas ?? "").toLowerCase();
    const isOverseas = overseasRaw
      ? ["y", "yes", "true", "1", "overseas", "foreign"].includes(overseasRaw)
      : nationality.toLowerCase() !== "india";

    if (roleKey && !role) return void report.errors.push({ row: rowNum, message: `Unknown role "${r.role ?? ""}". Use Batsman, Bowler, All-rounder or Wicketkeeper.` });
    if (!Number.isInteger(base) || base <= 0) return void report.errors.push({ row: rowNum, message: `Base price must be a positive whole number of rupees (got "${r.base ?? ""}").` });

    const parsed = playerSchema.safeParse({
      name: r.name,
      nationality,
      age: r.age ? Number(r.age) : null,
      role,
      battingStyle: r.battingStyle || null,
      bowlingStyle: r.bowlingStyle || null,
      basePrice: base,
      category: r.category || null,
      isOverseas,
      photoUrl: r.photoUrl && /^https?:\/\//.test(r.photoUrl) ? r.photoUrl : null,
    });
    if (!parsed.success) {
      return void report.errors.push({ row: rowNum, message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
    }
    const key = `${parsed.data.name.toLowerCase()}|${parsed.data.nationality.toLowerCase()}`;
    if (seen.has(key)) return void report.duplicatesInFile.push({ row: rowNum, name: parsed.data.name });
    seen.add(key);
    report.valid.push(parsed.data as PlayerInput);
  });
  return report;
}

export function sampleTemplate(): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([
    ["Name", "Nationality", "Age", "Role", "Batting Style", "Bowling Style", "Base Price (₹)", "Category", "Overseas (Y/N)"],
    ["Demo Player", "India", 27, "Batsman", "Right-hand bat", "Right-arm offbreak", 200, "Marquee", "N"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Players");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}
