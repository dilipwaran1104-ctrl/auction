import { NextResponse } from "next/server";
import * as E from "@/lib/engine";
import { actionSchema } from "@/lib/schemas";
import { handleError, requireAdmin, sameOrigin } from "@/lib/http";
import { verifyPassword } from "@/lib/auth";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(req);
    const actor = await requireAdmin();
    const { id } = await ctx.params;
    const a = actionSchema.parse(await req.json());
    let out: { duplicate: boolean; result?: E.ActionResult } | null = null;

    switch (a.type) {
      case "updateSettings": out = await E.updateSettings(id, actor, a.requestId, a.data); break;
      case "updateTeam": out = await E.updateTeam(id, actor, a.requestId, a.data); break;
      case "addPlayer": out = await E.addPlayer(id, actor, a.requestId, a.data); break;
      case "updatePlayer": out = await E.updatePlayer(id, actor, a.requestId, a.playerId, a.data); break;
      case "deletePlayer": out = await E.deletePlayer(id, actor, a.requestId, a.playerId); break;
      case "start": out = await E.startAuction(id, actor, a.requestId); break;
      case "pause": out = await E.pauseAuction(id, actor, a.requestId); break;
      case "resume": out = await E.resumeAuction(id, actor, a.requestId); break;
      case "complete": out = await E.completeAuction(id, actor, a.requestId); break;
      case "selectPlayer": out = await E.selectPlayer(id, actor, a.requestId, a.lotId); break;
      case "clearPlayer": out = await E.clearPlayer(id, actor, a.requestId); break;
      case "startBidding": out = await E.startBidding(id, actor, a.requestId); break;
      case "placeBid": out = await E.placeBid(id, actor, a.requestId, a.teamId, a.amount); break;
      case "withdrawBid": out = await E.withdrawLastBid(id, actor, a.requestId); break;
      case "sold": out = await E.markSold(id, actor, a.requestId, a.lotId); break;
      case "unsold": out = await E.markUnsold(id, actor, a.requestId, a.lotId); break;
      case "revertSale": out = await E.revertSale(id, actor, a.requestId, a.lotId); break;
      case "showTeamOnTv": out = await E.showTeamOnTv(id, actor, a.requestId, a.teamId); break;
      case "undo": out = await E.undoLast(id, actor, a.requestId); break;
      case "reset":
        if (!(await verifyPassword(a.password))) throw new E.AuctionError("Incorrect admin password.", 403);
        out = await E.resetAuction(id, actor, a.confirmName, a.requestId);
        break;
      case "setActiveDisplay": await E.setActiveDisplay(id, actor); break;
      case "deleteAuction": await E.deleteAuction(id, a.confirmName, actor); break;
    }
    return NextResponse.json({ ok: true, duplicate: out?.duplicate ?? false });
  } catch (e) {
    return handleError(e);
  }
}
