import { MongoServerError, type MongoClient } from "mongodb";
import { streamReward } from "./config.js";

interface StreamDay {
  _id: string;
  guildId: string;
  userId: string;
  day: string;
  streams?: string[];
  durationPoints?: number;
  rewardIds?: string[];
  rewardCredits?: { id: string; points: number }[];
}

interface WeeklyRecap {
  _id: string;
  claimUntil: Date;
  posted: boolean;
}

export type StreamPeriod = "allTime" | "weekly" | "monthly";
type PeriodTotals = Record<StreamPeriod, { points: number }>;

const legacyPointsPerStream = 100;
const legacyPoints = { $multiply: [{ $size: { $ifNull: ["$streams", []] } }, legacyPointsPerStream] };
const durationPoints = { $ifNull: ["$durationPoints", 0] };

export function streamPeriodStarts(today: string) {
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return { weekly: monday.toISOString().slice(0, 10), monthly: `${today.slice(0, 7)}-01` };
}

export function summarizeStreams(days: readonly Pick<StreamDay, "day" | "streams" | "durationPoints">[], today: string) {
  const starts = streamPeriodStarts(today);
  const totals: PeriodTotals = {
    allTime: { points: 0 },
    weekly: { points: 0 },
    monthly: { points: 0 },
  };
  for (const { day, streams, durationPoints = 0 } of days) {
    const points = (streams?.length ?? 0) * legacyPointsPerStream + durationPoints;
    totals.allTime.points += points;
    if (day >= starts.weekly) totals.weekly.points += points;
    if (day >= starts.monthly) totals.monthly.points += points;
  }
  return totals;
}

export async function createStreamStore(client: MongoClient, guildId: string) {
  const db = client.db("film_cord");
  const streamDays = db.collection<StreamDay>("stream_days");
  const weeklyRecaps = db.collection<WeeklyRecap>("stream_weekly_recaps");
  await streamDays.createIndex({ guildId: 1, userId: 1, day: 1 });

  return {
    async recordReward(userId: string, day: string, rewardId: string, points: number) {
      const filter = { _id: `${guildId}:${userId}:${day}` };
      const rewardIds = { $ifNull: ["$rewardIds", []] };
      const rewardCredits = { $ifNull: ["$rewardCredits", []] };
      const remaining = { $subtract: [streamReward.dailyPointLimit, { $add: [legacyPoints, durationPoints] }] };
      const canReward = { $and: [{ $gt: [remaining, 0] }, { $not: [{ $in: [rewardId, rewardIds] }] }] };
      const creditedPoints = { $min: [points, remaining] };
      const update = [{
        $set: {
          guildId,
          userId,
          day,
          durationPoints: { $cond: [canReward, { $add: [durationPoints, creditedPoints] }, durationPoints] },
          rewardIds: { $cond: [canReward, { $concatArrays: [rewardIds, [rewardId]] }, rewardIds] },
          rewardCredits: {
            $cond: [canReward, { $concatArrays: [rewardCredits, [{ id: rewardId, points: creditedPoints }]] }, rewardCredits],
          },
        },
      }];
      const options = { returnDocument: "after", projection: { rewardCredits: 1 } } as const;
      let updated;
      try {
        updated = await streamDays.findOneAndUpdate(filter, update, { ...options, upsert: true });
      } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        // Another write created the day first. Recheck the cap and ID on that row.
        updated = await streamDays.findOneAndUpdate(filter, update, options);
      }
      return updated?.rewardCredits?.find((reward) => reward.id === rewardId)?.points ?? 0;
    },

    async claimWeeklyRecap(weekEnd: string, now: Date) {
      const filter = { _id: `${guildId}:${weekEnd}`, posted: false, claimUntil: { $lte: now } };
      const claimUntil = new Date(now.getTime() + 5 * 60_000);
      try {
        await weeklyRecaps.updateOne(filter, { $set: { claimUntil, posted: false } }, { upsert: true });
        return "claimed";
      } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        const recap = await weeklyRecaps.findOne({ _id: filter._id });
        return recap?.posted ? "posted" : "pending";
      }
    },

    async completeWeeklyRecap(weekEnd: string) {
      await weeklyRecaps.updateOne({ _id: `${guildId}:${weekEnd}` }, { $set: { posted: true } });
    },

    async profile(userId: string, today: string) {
      const days = await streamDays.find({ guildId, userId, day: { $lte: today } }).toArray();
      return summarizeStreams(days, today);
    },

    async leaderboard(today: string, period: StreamPeriod) {
      const starts = streamPeriodStarts(today);
      const sumSince = (since: string) => ({
        $sum: { $cond: [{ $gte: ["$day", since] }, "$points", 0] },
      });
      const ranking = `${period}.points`;
      return streamDays.aggregate<PeriodTotals & { userId: string }>([
        { $match: { guildId, day: { $lte: today } } },
        { $project: {
          userId: 1,
          day: 1,
          points: { $add: [legacyPoints, durationPoints] },
        } },
        { $group: {
          _id: "$userId",
          allTimePoints: { $sum: "$points" },
          weeklyPoints: sumSince(starts.weekly),
          monthlyPoints: sumSince(starts.monthly),
        } },
        { $project: {
          _id: 0,
          userId: "$_id",
          allTime: { points: "$allTimePoints" },
          weekly: { points: "$weeklyPoints" },
          monthly: { points: "$monthlyPoints" },
        } },
        { $match: { [ranking]: { $gt: 0 } } },
        { $sort: { [ranking]: -1, userId: 1 } },
      ]).toArray();
    },
  };
}

export type StreamStore = Awaited<ReturnType<typeof createStreamStore>>;
