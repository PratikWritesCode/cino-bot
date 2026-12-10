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
  const streamDays = client.db("film_cord").collection<StreamDay>("stream_days");
  await streamDays.createIndex({ guildId: 1, userId: 1, day: 1 });

  return {
    async recordReward(userId: string, day: string, rewardId: string, points: number) {
      const filter = { _id: `${guildId}:${userId}:${day}` };
      const rewardIds = { $ifNull: ["$rewardIds", []] };
      const remaining = { $subtract: [streamReward.dailyPointLimit, { $add: [legacyPoints, durationPoints] }] };
      const canReward = { $and: [{ $gt: [remaining, 0] }, { $not: [{ $in: [rewardId, rewardIds] }] }] };
      const update = [{
        $set: {
          guildId,
          userId,
          day,
          durationPoints: { $cond: [canReward, { $add: [durationPoints, { $min: [points, remaining] }] }, durationPoints] },
          rewardIds: { $cond: [canReward, { $concatArrays: [rewardIds, [rewardId]] }, rewardIds] },
        },
      }];
      try {
        await streamDays.updateOne(filter, update, { upsert: true });
      } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        // Another write created the day first. Recheck the cap and ID on that row.
        await streamDays.updateOne(filter, update);
      }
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
