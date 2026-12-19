import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Tv, LogOut } from "lucide-react";
import CreateAuctionForm from "./CreateAuctionForm";
import LogoutButton from "./LogoutButton";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  if (!(await getAdmin())) redirect("/admin/login");
  const list = await prisma.auctionSession.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, season: true, status: true, isActiveDisplay: true, _count: { select: { lots: true } } },
  });
  return (
    <main className="mx-auto max-w-5xl p-6 space-y-8">
      <header className="flex items-center justify-between">
        <h1 className="display text-3xl font-semibold text-gold">AUCTION CONTROL ROOM</h1>
        <div className="flex gap-2">
          <Link href="/auction/live" target="_blank" className="btn btn-ghost"><Tv size={16} /> Open public display</Link>
          <LogoutButton><LogOut size={16} /> Sign out</LogoutButton>
        </div>
      </header>

      <section>
        <h2 className="display text-xl mb-3">Your auctions</h2>
        {list.length === 0 && <p className="text-muted">No auctions yet. Create one below.</p>}
        <div className="grid gap-3">
          {list.map((a) => (
            <Link key={a.id} href={`/admin/${a.id}`} className="card flex items-center justify-between p-4 hover:border-gold transition-colors">
              <div>
                <div className="font-semibold">{a.name} <span className="text-muted font-normal">· {a.season}</span></div>
                <div className="text-sm text-muted">{a._count.lots} players{a.isActiveDisplay ? " · shown on public display" : ""}</div>
              </div>
              <span className="rounded-full border border-line px-3 py-1 text-xs tracking-wider text-gold">{a.status}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="display text-xl mb-1">Create a new auction</h2>
        <p className="text-sm text-muted mb-4">Ten default teams are created automatically. Purse and squad rules depend on the season you are running, so set them here; they can be edited until the auction starts.</p>
        <CreateAuctionForm />
      </section>
    </main>
  );
}
