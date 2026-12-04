import { MongoServerError, type MongoClient } from "mongodb";
import { streamReward } from "./config.js";

interface StreamDay {
  _id: string;
  guildId: string;
  userId: string;
  day: string;
  streams: string[];
  unpaidStreams?: string[];
}

export type StreamPeriod = "allTime" | "weekly" | "monthly";
type StreamTotals = { streams: number; points: number };
type PeriodTotals = Record<StreamPeriod, StreamTotals>;

const dayNumber = (day: string) => Date.parse(day) / 86_400_000;

export function streamPeriodStarts(today: string) {
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return { weekly: monday.toISOString().slice(0, 10), monthly: `${today.slice(0, 7)}-01` };
}

export function summarizeStreams(days: readonly Pick<StreamDay, "day" | "streams" | "unpaidStreams">[], today: string) {
  const starts = streamPeriodStarts(today);
  const totals: PeriodTotals = {
    allTime: { streams: 0, points: 0 },
    weekly: { streams: 0, points: 0 },
    monthly: { streams: 0, points: 0 },
  };
  let currentStreak = 0;
  let bestStreak = 0;
  let lastDay = -Infinity;
  for (const { day, streams, unpaidStreams } of days) {
    const date = dayNumber(day);
    currentStreak = date === lastDay + 1 ? currentStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, currentStreak);
    const count = streams.length + (unpaidStreams?.length ?? 0);
    const points = streams.length * streamReward.points;
    totals.allTime.streams += count;
    totals.allTime.points += points;
    if (day >= starts.weekly) {
      totals.weekly.streams += count;
      totals.weekly.points += points;
    }
    if (day >= starts.monthly) {
      totals.monthly.streams += count;
      totals.monthly.points += points;
    }
    lastDay = date;
  }
  if (lastDay < dayNumber(today) - 1) currentStreak = 0;
  return { ...totals, currentStreak, bestStreak };
}

export async function createStreamStore(client: MongoClient, guildId: string) {
  const streamDays = client.db("film_cord").collection<StreamDay>("stream_days");
  await streamDays.createIndex({ guildId: 1, userId: 1, day: 1 });

  return {
    async recordStream(userId: string, day: string, streamId: string) {
      const filter = { _id: `${guildId}:${userId}:${day}` };
      const rewarded = { $ifNull: ["$streams", []] };
      const unpaid = { $ifNull: ["$unpaidStreams", []] };
      const isNew = { $not: [{ $in: [streamId, { $concatArrays: [rewarded, unpaid] }] }] };
      const hasRewardSlot = { $lt: [{ $size: rewarded }, streamReward.dailyLimit] };
      const update = [{
        $set: {
          guildId,
          userId,
          day,
          streams: { $cond: [{ $and: [isNew, hasRewardSlot] }, { $concatArrays: [rewarded, [streamId]] }, rewarded] },
          unpaidStreams: { $cond: [{ $and: [isNew, { $not: [hasRewardSlot] }] }, { $concatArrays: [unpaid, [streamId]] }, unpaid] },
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
      const days = await streamDays.find({ guildId, userId, day: { $lte: today } }).sort({ day: 1 }).toArray();
      return summarizeStreams(days, today);
    },

    async leaderboard(today: string, period: StreamPeriod) {
      const starts = streamPeriodStarts(today);
      const sumSince = (field: "$streams" | "$points", since: string) => ({
        $sum: { $cond: [{ $gte: ["$day", since] }, field, 0] },
      });
      const ranking = `${period}.points`;
      return streamDays.aggregate<PeriodTotals & { userId: string }>([
        { $match: { guildId, day: { $lte: today } } },
        { $project: {
          userId: 1,
          day: 1,
          streams: { $add: [{ $size: "$streams" }, { $size: { $ifNull: ["$unpaidStreams", []] } }] },
          points: { $multiply: [{ $size: "$streams" }, streamReward.points] },
        } },
        { $group: {
          _id: "$userId",
          allTimeStreams: { $sum: "$streams" },
          allTimePoints: { $sum: "$points" },
          weeklyStreams: sumSince("$streams", starts.weekly),
          weeklyPoints: sumSince("$points", starts.weekly),
          monthlyStreams: sumSince("$streams", starts.monthly),
          monthlyPoints: sumSince("$points", starts.monthly),
        } },
        { $project: {
          _id: 0,
          userId: "$_id",
          allTime: { streams: "$allTimeStreams", points: "$allTimePoints" },
          weekly: { streams: "$weeklyStreams", points: "$weeklyPoints" },
          monthly: { streams: "$monthlyStreams", points: "$monthlyPoints" },
        } },
        { $match: { [ranking]: { $gt: 0 } } },
        { $sort: { [ranking]: -1, userId: 1 } },
      ]).toArray();
    },
  };
}

export type StreamStore = Awaited<ReturnType<typeof createStreamStore>>;
