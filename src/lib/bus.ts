import { EventEmitter } from "node:events";

// In-process notifier. The database `version` column is the source of truth; the SSE route
// additionally polls it, so this only makes updates instant on a single Node process.
const g = globalThis as unknown as { auctionBus?: EventEmitter };
export const bus = g.auctionBus ?? new EventEmitter();
bus.setMaxListeners(200);
g.auctionBus = bus;

export function publishChange(auctionId: string) {
  bus.emit("change", auctionId);
}
