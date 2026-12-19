import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, verifyCredentials, clearSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleError, sameOrigin } from "@/lib/http";

const attempts = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    const rec = attempts.get(ip);
    if (rec && rec.n >= 5 && rec.until > Date.now()) {
      return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
    }
    const { username, password } = z.object({ username: z.string().max(100), password: z.string().max(200) }).parse(await req.json());
    const ok = await verifyCredentials(username, password);
    if (!ok) {
      attempts.set(ip, { n: (rec && rec.until > Date.now() ? rec.n : 0) + 1, until: Date.now() + 60_000 });
      await prisma.auditLog.create({ data: { actor: username.slice(0, 50), action: "LOGIN_FAILED", ip } });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }
    attempts.delete(ip);
    await createSession(username);
    await prisma.auditLog.create({ data: { actor: username, action: "LOGIN", ip } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE() {
  await clearSession();
  return NextResponse.json({ ok: true });
}
