// Usage: node scripts/make-admin-hash.mjs "your-new-password"
// Prints the line to paste into .env (the hash is base64-encoded so `$` characters survive env parsing).
import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw || pw.length < 10) {
  console.error('Usage: node scripts/make-admin-hash.mjs "<password of at least 10 characters>"');
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 12);
console.log(`ADMIN_PASSWORD_HASH_B64="${Buffer.from(hash).toString("base64")}"`);
