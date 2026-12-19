import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";

export const COOKIE = "auction_admin";
const MAX_AGE = 60 * 60 * 12; // 12h

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars).");
  return new TextEncoder().encode(s);
}

function passwordHash(): string | null {
  const b64 = process.env.ADMIN_PASSWORD_HASH_B64;
  if (b64) return Buffer.from(b64, "base64").toString("utf8");
  return process.env.ADMIN_PASSWORD_HASH ?? null;
}

export async function verifyCredentials(username: string, password: string): Promise<boolean> {
  const u = process.env.ADMIN_USERNAME;
  const h = passwordHash();
  if (!u || !h) return false;
  // always run bcrypt to keep timing similar whether or not the username matches
  const ok = await bcrypt.compare(password, h);
  return ok && username === u;
}

export async function verifyPassword(password: string): Promise<boolean> {
  const h = passwordHash();
  return !!h && bcrypt.compare(password, h);
}

export async function createSession(username: string) {
  const token = await new SignJWT({ sub: username, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

/** Returns the admin username, or null. Use in every admin route handler and server page. */
export async function getAdmin(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.role === "admin" ? String(payload.sub) : null;
  } catch {
    return null;
  }
}
