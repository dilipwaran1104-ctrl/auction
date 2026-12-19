// Copies only the photos/logos the database actually uses into deploy-bundle/uploads-used, then pack.ps1 archives them.
const { execSync } = require("child_process");
const fs = require("fs"), path = require("path");
const sql = `select "photoUrl" from "Player" where "photoUrl" is not null union select "logoUrl" from "Team" where "logoUrl" is not null`;
fs.writeFileSync("pack.tmp.sql", sql);
const rows = execSync(`"C:/Program Files/PostgreSQL/18/bin/psql.exe" -U postgres -h localhost -d auction -tA -f pack.tmp.sql`).toString().split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
fs.unlinkSync("pack.tmp.sql");
const dest = path.join("deploy-bundle", "uploads-used");
fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
let n = 0, missing = 0;
for (const u of rows) { const f = path.basename(u); const src = path.join("uploads", f); if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(dest, f)); n++; } else { missing++; console.log("missing file:", f); } }
console.log(`photos copied: ${n}, missing: ${missing}`);
