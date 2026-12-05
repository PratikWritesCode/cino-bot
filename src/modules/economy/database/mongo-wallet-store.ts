import { type MongoClient, MongoServerError } from "mongodb";
import { findStudioJob, maxWorkLevel, shiftXp, starterJob, studioJobs, xpForLevel } from "../models/studio-job.js";
import { rewards, shiftCooldownExemptUserId, type WalletBalance, type WalletDocument, type WalletStore } from "../models/wallet.js";

const currentWorkXp = { $ifNull: ["$workXp", 0] };
const remainingWorkXp = { $max: [0, { $subtract: [xpForLevel(maxWorkLevel), currentWorkXp] }] };
const xpEarned = { $min: [shiftXp, remainingWorkXp] };
const shiftJob = {
  $switch: {
    branches: studioJobs.filter(({ level }) => level > 1).map((job) => ({
      case: { $and: [{ $eq: ["$jobId", job.id] }, { $gte: [currentWorkXp, xpForLevel(job.level)] }] },
      then: job,
    })),
    default: starterJob,
  },
};
const shiftBasePay = { $floor: { $divide: [{ $multiply: ["$$job.pay", rewards.shift.basePayPercent] }, 100] } };
// Leave time to publish and settle the game, even if Discord is slow.
const shiftReservationMs = 2 * 60 * 1000;

export function createMongoWalletStore(client: MongoClient): WalletStore {
  const wallets = client.db("film_cord").collection<WalletDocument>("economy_wallets");

  return {
    async profile(guildId, userId) {
      const wallet = await wallets.findOne({ _id: `${guildId}:${userId}` });
      return {
        balance: wallet?.balance ?? 0,
        workXp: wallet?.workXp ?? 0,
        job: findStudioJob(wallet?.jobId) ?? starterJob,
      };
    },

    async selectJob(guildId, userId, job) {
      const minimumXp = xpForLevel(job.level);
      const result = await wallets.updateOne({
        _id: `${guildId}:${userId}`,
        ...(minimumXp > 0 ? { workXp: { $gte: minimumXp } } : {}),
      }, { $set: { jobId: job.id } });
      // A member without a wallet already has the starter job by default.
      return minimumXp === 0 || result.matchedCount > 0;
    },

    async claim({ guildId, userId, kind, interactionId, requestedAt }) {
      const { cooldownMs } = rewards[kind];
      const isShift = kind === "shift";
      const exempt = isShift && userId === shiftCooldownExemptUserId;
      const filter = { _id: `${guildId}:${userId}` };
      const claimField = `claims.${kind}`;
      const storedClaim = `$${claimField}`;
      const nextClaim = {
        interactionId,
        nextAt: exempt ? requestedAt : new Date(requestedAt.getTime() + cooldownMs),
        ...(exempt ? { activeUntil: { $add: ["$$NOW", shiftReservationMs] } } : {}),
      };
      // A missing claim is immediately eligible. Daily and shift use separate fields.
      const storedNextAt = { $ifNull: [`${storedClaim}.nextAt`, new Date(0)] };
      const canClaim = exempt ? { $and: [
        { $lte: [{ $ifNull: [`${storedClaim}.activeUntil`, new Date(0)] }, requestedAt] },
        { $ne: [{ $ifNull: [`${storedClaim}.interactionId`, ""] }, interactionId] },
      ] } : { $lte: [storedNextAt, requestedAt] };
      const currentBalance = { $ifNull: ["$balance", 0] };

      const amount = isShift ? { $let: { vars: { job: shiftJob }, in: shiftBasePay } } : rewards.daily.amount;
      const claim = isShift
        ? { $let: { vars: { job: shiftJob }, in: {
          ...nextClaim, amount: shiftBasePay, fullAmount: "$$job.pay", jobId: "$$job.id", xpEarned,
          shiftNumber: { $add: [{ $ifNull: [`${storedClaim}.shiftNumber`, 0] }, 1] },
        } } }
        : { $literal: { ...nextClaim, amount: rewards.daily.amount } };

      // Resolve the job and cooldown from the same wallet state used to award coins and XP.
      const update = [{
        $set: {
          guildId,
          userId,
          balance: { $cond: [canClaim, { $add: [currentBalance, amount] }, currentBalance] },
          [claimField]: { $cond: [canClaim, claim, storedClaim] },
          ...(isShift ? { workXp: { $cond: [canClaim, { $add: [currentWorkXp, xpEarned] }, currentWorkXp] } } : {}),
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
      const claimed = recordedClaim.interactionId === interactionId;
      return {
        amount: claimed ? recordedClaim.amount : 0,
        balance: wallet.balance,
        nextAt: recordedClaim.nextAt,
        workXp: wallet.workXp ?? 0,
        xpEarned: claimed ? recordedClaim.xpEarned ?? 0 : 0,
        ...(isShift ? { job: findStudioJob(recordedClaim.jobId) ?? starterJob } : {}),
        ...(isShift && claimed ? { shiftNumber: recordedClaim.shiftNumber ?? 1 } : {}),
      };
    },

    async completeShift(guildId, userId, interactionId, won) {
      const wallet = await wallets.findOneAndUpdate({
        _id: `${guildId}:${userId}`,
        "claims.shift.interactionId": interactionId,
        "claims.shift.fullAmount": { $exists: true },
      }, [{
        $set: {
          ...(won ? {
            // Once paid in full, subsequent updates add zero for this shift.
            balance: { $add: ["$balance", { $subtract: ["$claims.shift.fullAmount", "$claims.shift.amount"] }] },
          } : {}),
          "claims.shift.amount": won ? "$claims.shift.fullAmount" : "$claims.shift.amount",
          ...(userId === shiftCooldownExemptUserId ? {
            "claims.shift.activeUntil": { $min: ["$claims.shift.activeUntil", "$$NOW"] },
          } : {}),
        },
      }], { returnDocument: "after" });
      const shift = wallet?.claims?.shift;
      if (!wallet || !shift) throw new Error("Could not save the studio shift bonus.");
      return { amount: shift.amount, balance: wallet.balance };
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
