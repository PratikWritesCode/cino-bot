import { MongoServerError, type Collection } from "mongodb";
import { applyInventoryAction, emptyInventory, type InventoryDocument, type InventoryStore } from "../models/inventory.js";
import { lootCatalog } from "../models/loot-catalog.js";
import type { WalletDocument } from "../models/wallet.js";

const receiptLifetimeMs = 15 * 60 * 1_000;
const netWorth = {
  $add: [
    { $ifNull: ["$balance", 0] },
    ...Object.entries(lootCatalog).map(([id, { value }]) => ({
      $multiply: [{ $ifNull: [`$inventory.loot.${id}`, 0] }, value],
    })),
    { $sum: {
      $map: {
        input: { $objectToArray: { $ifNull: ["$inventory.gear", {}] } },
        as: "purchase",
        in: "$$purchase.v",
      },
    } },
  ],
};

export function createMongoInventoryStore(wallets: Collection<WalletDocument>): InventoryStore {
  return {
    async get(userId) {
      const wallet = await wallets.findOne({ _id: userId }, { projection: {
        "inventory.loot": 1,
        "inventory.gear": 1,
        "inventory.discoveries": 1,
        "inventory.nextSearch": 1,
      } });
      return wallet?.inventory ?? emptyInventory;
    },

    async apply(userId, interactionId, requestedAt, action) {
      const cutoff = new Date(Date.now() - receiptLifetimeMs);
      if (requestedAt < cutoff) return { status: "expired" };

      for (;;) {
        const wallet = await wallets.findOne({ _id: userId }, {
          projection: { balance: 1, inventory: 1 },
          readPreference: "primary",
        });
        const stored = wallet?.inventory;
        const receipt = stored?.receipts.find((entry) => entry.interactionId === interactionId);
        if (receipt) return receipt.result;

        const change = applyInventoryAction(stored ?? emptyInventory, wallet?.balance ?? 0, action, requestedAt);
        if (!("inventory" in change)) return change.result;

        const inventory: InventoryDocument = {
          ...change.inventory,
          revision: (stored?.revision ?? 0) + 1,
          receipts: [
            ...(stored?.receipts.filter((entry) => entry.requestedAt >= cutoff) ?? []),
            { interactionId, requestedAt, result: change.result },
          ],
        };

        if (!wallet) {
          try {
            await wallets.insertOne({ _id: userId, userId, balance: change.balanceChange, inventory });
            return change.result;
          } catch (error) {
            if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
            continue;
          }
        }

        // The revision protects items and cooldowns. The balance guard and $inc allow concurrent daily/shift credits.
        const update = await wallets.updateOne({
          _id: userId,
          "inventory.revision": stored?.revision ?? { $exists: false },
          ...(change.balanceChange < 0 ? { balance: { $gte: -change.balanceChange } } : {}),
        }, {
          $set: { inventory },
          $inc: { balance: change.balanceChange },
        });
        if (update.matchedCount) return change.result;
      }
    },

    async topTenByNetWorth() {
      return wallets.aggregate<{ userId: string; netWorth: number }>([
        { $project: { _id: 0, userId: 1, netWorth } },
        { $match: { netWorth: { $gt: 0 } } },
        { $sort: { netWorth: -1, userId: 1 } },
        { $limit: 10 },
      ]).toArray();
    },
  };
}
