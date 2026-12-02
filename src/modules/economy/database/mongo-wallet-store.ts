import { type MongoClient, MongoServerError } from "mongodb";
import { rewards, type WalletBalance, type WalletClaim, type WalletDocument, type WalletStore } from "../models/wallet.js";

export function createMongoWalletStore(client: MongoClient): WalletStore {
  const wallets = client.db("film_cord").collection<WalletDocument>("economy_wallets");

  return {
    async balance(guildId, userId) {
      const wallet = await wallets.findOne({ _id: `${guildId}:${userId}` });
      return wallet?.balance ?? 0;
    },

    async claim({ guildId, userId, kind, interactionId, requestedAt }) {
      const { amount, cooldownMs } = rewards[kind];
      const filter = { _id: `${guildId}:${userId}` };
      const claimField = `claims.${kind}`;
      const storedClaim = `$${claimField}`;
      const nextClaim: WalletClaim = {
        interactionId,
        amount,
        nextAt: new Date(requestedAt.getTime() + cooldownMs),
      };
      // A missing claim is immediately eligible. Daily and shift use separate fields.
      const storedNextAt = { $ifNull: [`${storedClaim}.nextAt`, new Date(0)] };
      const canClaim = { $lte: [storedNextAt, requestedAt] };
      const currentBalance = { $ifNull: ["$balance", 0] };

      // MongoDB checks the cooldown and updates both fields atomically.
      const update = [{
        $set: {
          guildId,
          userId,
          balance: { $cond: [canClaim, { $add: [currentBalance, amount] }, currentBalance] },
          [claimField]: { $cond: [canClaim, { $literal: nextClaim }, storedClaim] },
        },
      }];
      const options = { upsert: true, returnDocument: "after" } as const;
      const wallet = await wallets.findOneAndUpdate(filter, update, options).catch((error: unknown) => {
        if (error instanceof MongoServerError && error.code === 11000) {
          // Another interaction created the wallet during this upsert. Recheck its stored cooldown.
          return wallets.findOneAndUpdate(filter, update, options);
        }
        throw error;
      });
      const recordedClaim = wallet?.claims?.[kind];
      if (!wallet || !recordedClaim) {
        throw new Error("Could not save the economy reward.");
      }
      return {
        amount: recordedClaim.interactionId === interactionId ? recordedClaim.amount : 0,
        balance: wallet.balance,
        nextAt: recordedClaim.nextAt,
      };
    },

    async topTen(guildId) {
      return wallets.find({ guildId, balance: { $gt: 0 } })
        .sort({ balance: -1, userId: 1 })
        .limit(10)
        .project<WalletBalance>({ _id: 0, userId: 1, balance: 1 })
        .toArray();
    },
  };
}
