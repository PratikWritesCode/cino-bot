import { MongoServerError, type MongoClient } from "mongodb";
import { cappedPoints, firstAwardMs, scoreSession } from "./session-score.js";

interface StreamDay {
  _id: string;
  guildId: string;
  userId: string;
  day: string;
  streams?: string[];
  durationPoints?: number;
  streamedMs?: number;
  firstStart?: number;
  untilNext?: number;
}

export interface StreamSession {
  _id: string;
  guildId: string;
  userId: string;
  channelId: string;
  voiceId: string | null;
  startedAt: number;
  status: "open" | "closed" | "review";
  pausedAt?: number;
  endedAt?: number;
  durationMs?: number;
  points?: number;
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
  const sessions = db.collection<StreamSession>("stream_sessions");
  await sessions.createIndex({ guildId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: "open" } });
  await sessions.createIndex({ guildId: 1, status: 1, startedAt: 1 });
  await streamDays.createIndex({ guildId: 1, userId: 1, day: 1 });

  return {
    openSessions: () => sessions.find({ guildId, status: "open" }).toArray(),
    startSession: (stream: StreamSession) => sessions.updateOne({ _id: stream._id }, { $setOnInsert: stream }, { upsert: true }),
    pauseSessions: (now: number) => sessions.updateMany({ guildId, status: "open", pausedAt: { $exists: false } }, { $set: { pausedAt: now } }),
    resumeSession: (id: string) => sessions.updateOne({ guildId, _id: id, status: "open" }, { $unset: { pausedAt: "" } }),
    reviewSession: (id: string) => sessions.updateOne({ guildId, _id: id, status: "open" }, { $set: { status: "review" } }),
    async closeSession(id: string, endedAt: number, dayKey: (date: Date) => string) {
      return client.withSession((session) => session.withTransaction(async () => {
        const stream = await sessions.findOne({ guildId, _id: id }, { session });
        if (!stream || stream.status !== "open") return stream?.points ?? 0;
        const userId = stream.userId;
        const firstDay = dayKey(new Date(stream.startedAt));
        const previous = await streamDays.findOne({ _id: `${guildId}:${userId}:${firstDay}` }, { session });
        let credited = 0;
        for (const part of scoreSession(stream.startedAt, endedAt, previous?.untilNext ?? firstAwardMs, dayKey)) {
          const _id = `${guildId}:${userId}:${part.day}`;
          const row = part.day === firstDay ? previous : await streamDays.findOne({ _id }, { session });
          const existing = (row?.streams?.length ?? 0) * legacyPointsPerStream + (row?.durationPoints ?? 0);
          const points = cappedPoints(part.points, existing);
          await streamDays.updateOne({ _id }, {
            $set: { guildId, userId, day: part.day, untilNext: part.untilNext },
            $min: { firstStart: part.start }, $inc: { streamedMs: part.duration, durationPoints: points },
          }, { session, upsert: true });
          credited += points;
        }
        await sessions.updateOne({ _id: id }, { $set: { status: "closed", endedAt,
          durationMs: Math.max(0, endedAt - stream.startedAt), points: credited } }, { session });
        return credited;
      }));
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
