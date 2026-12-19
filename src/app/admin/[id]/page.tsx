import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import Console from "./Console";

export const dynamic = "force-dynamic";

export default async function AuctionAdmin({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdmin())) redirect("/admin/login");
  const { id } = await params;
  return <Console auctionId={id} />;
}
