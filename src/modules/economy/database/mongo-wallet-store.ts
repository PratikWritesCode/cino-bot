import { type Db, type MongoClient, MongoServerError } from "mongodb";
import { emptyInventory, getCollectionProgress, getInventoryValue } from "../models/inventory.js";
import { findStudioJob, maxWorkLevel, shiftXp, starterJob, studioJobs, xpForLevel } from "../models/studio-job.js";
import { rewards, type RewardKind, type WalletBalance, type WalletDocument, type WalletStore, type WalletWorkXp } from "../models/wallet.js";
import { createMongoInventoryStore } from "./mongo-inventory-store.js";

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
const collectionName = "economy_global_wallets";

// MongoDB compares the fields of these objects in order. The wallet ID breaks ties.
function latestClaim(kind: RewardKind) {
  const claim = `$claims.${kind}`;
  return { $max: { nextAt: { $ifNull: [`${claim}.nextAt`, null] }, walletId: "$_id", claim } };
}

async function importGuildWallets(database: Db): Promise<void> {
  await database.collection("economy_wallets").aggregate([
    { $match: { _id: /^\d+:\d+$/ } },
    { $set: { userId: { $arrayElemAt: [{ $split: ["$_id", ":"] }, 1] } } },
    { $group: {
      _id: "$userId",
      balance: { $sum: "$balance" },
      workXp: { $sum: "$workXp" },
      job: { $max: { workXp: currentWorkXp, id: { $ifNull: ["$jobId", null] } } },
      daily: latestClaim("daily"),
      shift: latestClaim("shift"),
      shiftNumber: { $sum: "$claims.shift.shiftNumber" },
    } },
    { $project: {
      userId: "$_id",
      balance: 1,
      workXp: { $min: ["$workXp", xpForLevel(maxWorkLevel)] },
      jobId: { $ifNull: ["$job.id", "$$REMOVE"] },
      "claims.daily": { $ifNull: ["$daily.claim", "$$REMOVE"] },
      "claims.shift": { $cond: [
        "$shift.claim",
        { $mergeObjects: ["$shift.claim", { shiftNumber: "$shiftNumber" }] },
        "$$REMOVE",
      ] },
    } },
    // Later startups preserve any changes already made to a global wallet.
    { $merge: { into: collectionName, on: "_id", whenMatched: "keepExisting", whenNotMatched: "insert" } },
  ], { readPreference: "primary" }).toArray();
}

export async function createMongoWalletStore(client: MongoClient): Promise<WalletStore> {
  const database = client.db("film_cord");
  try {
    await importGuildWallets(database);
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    await importGuildWallets(database);
  }
  const wallets = database.collection<WalletDocument>(collectionName);

  return {
    inventory: createMongoInventoryStore(wallets),

    async profile(userId) {
      const wallet = await wallets.findOne({ _id: userId }, { projection: {
        balance: 1, workXp: 1, jobId: 1, "inventory.loot": 1, "inventory.gear": 1, "inventory.discoveries": 1,
      } });
      const inventory = wallet?.inventory ?? emptyInventory;
      return {
        balance: wallet?.balance ?? 0,
        workXp: wallet?.workXp ?? 0,
        job: findStudioJob(wallet?.jobId) ?? starterJob,
        inventoryValue: getInventoryValue(inventory),
        trophies: getCollectionProgress(inventory).filter(({ completed }) => completed).map(({ trophy }) => trophy),
      };
    },

    async selectJob(userId, job) {
      const minimumXp = xpForLevel(job.level);
      const result = await wallets.updateOne({
        _id: userId,
        ...(minimumXp > 0 ? { workXp: { $gte: minimumXp } } : {}),
      }, { $set: { jobId: job.id } });
      // A member without a wallet already has the starter job by default.
      return minimumXp === 0 || result.matchedCount > 0;
    },

    async claim({ userId, kind, interactionId, requestedAt }) {
      const { cooldownMs } = rewards[kind];
      const isShift = kind === "shift";
      const filter = { _id: userId };
      const claimField = `claims.${kind}`;
      const storedClaim = `$${claimField}`;
      const nextClaim = {
        interactionId,
        nextAt: new Date(requestedAt.getTime() + cooldownMs),
      };
      // A missing claim is immediately eligible. Daily and shift use separate fields.
      const storedNextAt = { $ifNull: [`${storedClaim}.nextAt`, new Date(0)] };
      const canClaim = { $lte: [storedNextAt, requestedAt] };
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

    async completeShift(userId, interactionId, won) {
      const wallet = await wallets.findOneAndUpdate({
        _id: userId,
        "claims.shift.interactionId": interactionId,
        "claims.shift.fullAmount": { $exists: true },
      }, [{
        $set: {
          ...(won ? {
            // Once paid in full, subsequent updates add zero for this shift.
            balance: { $add: ["$balance", { $subtract: ["$claims.shift.fullAmount", "$claims.shift.amount"] }] },
          } : {}),
          "claims.shift.amount": won ? "$claims.shift.fullAmount" : "$claims.shift.amount",
        },
      }], { returnDocument: "after" });
      const shift = wallet?.claims?.shift;
      if (!wallet || !shift) throw new Error("Could not save the studio shift bonus.");
      return { amount: shift.amount, balance: wallet.balance };
    },

    async topTen() {
      return wallets.find({ balance: { $gt: 0 } })
        .sort({ balance: -1, userId: 1 })
        .limit(10)
        .project<WalletBalance>({ _id: 0, userId: 1, balance: 1 })
        .toArray();
    },

    async topTenByXp() {
      return wallets.find({ workXp: { $gt: 0 } })
        .sort({ workXp: -1, userId: 1 })
        .limit(10)
        .project<WalletWorkXp>({ _id: 0, userId: 1, workXp: 1 })
        .toArray();
    },
  };
}
