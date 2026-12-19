import Link from "next/link";

export default function Home() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-6">
        <h1 className="display text-5xl font-bold text-gold">LIVE CRICKET AUCTION</h1>
        <div className="flex justify-center gap-3">
          <Link href="/auction/live" className="btn btn-gold">Public live display</Link>
          <Link href="/admin" className="btn btn-ghost">Admin sign in</Link>
        </div>
      </div>
    </main>
  );
}
