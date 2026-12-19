import type { Metadata } from "next";
import LiveDisplay from "./LiveDisplay";

export const metadata: Metadata = { title: "Live Auction" };
export const dynamic = "force-dynamic";

export default async function LivePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <LiveDisplay auctionId={typeof id === "string" ? id : null} />;
}
