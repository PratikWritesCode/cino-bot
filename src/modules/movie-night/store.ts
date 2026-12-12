import { ObjectId, type MongoClient } from "mongodb";
import type { TitleResult } from "../entertainment/services/title-search.js";

export type MovieNightStatus = "draft" | "scheduled" | "active" | "completed" | "cancelled";
export type MovieNightFilm = Pick<TitleResult, "name" | "year" | "overview" | "posterUrl" | "imdbId" | "letterboxdUrl" | "detailsUrl">
  & { runtime: number | null; rating?: number | null; trailerUrl?: string | null; backdropUrl?: string | null };

export interface MovieNightDraft {
  guildId: string;
  organizerId: string;
  hostId: string;
  voiceChannelId: string;
  announcementChannelId: string;
  name: string;
  start: Date;
  timezone: string;
  localStart: string;
  films: MovieNightFilm[];
  note?: string;
}

export interface MovieNight extends MovieNightDraft {
  _id: string;
  status: MovieNightStatus;
  discordEventId?: string;
  announcementId?: string;
  creationStarted?: boolean;
  expiresAt?: Date;
  busyUntil?: Date;
}

const upcoming = ["scheduled", "active"] as const;
export const movieNightsPerPage = 10;

export async function createMovieNightStore(client: MongoClient) {
  const events = client.db("film_cord").collection<MovieNight>("movie_night_events");
  await events.createIndexes([
    { key: { guildId: 1, status: 1, start: 1 } },
    { key: { discordEventId: 1 }, sparse: true, unique: true },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ]);

  return {
    async saveDraft(draft: MovieNightDraft) {
      const event: MovieNight = {
        ...draft, _id: new ObjectId().toHexString(), status: "draft", expiresAt: new Date(Date.now() + 30 * 60_000),
      };
      await events.insertOne(event);
      return event;
    },
    get: (guildId: string, id: string) => events.findOne({ _id: id, guildId }),
    claim(guildId: string, id: string, status: "draft" | "upcoming", organizerId?: string) {
      const now = new Date();
      return events.findOneAndUpdate({
        _id: id, guildId, status: status === "draft" ? "draft" : { $in: [...upcoming] },
        ...(organizerId ? { organizerId } : {}),
        $and: [
          { $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
          { $or: [{ busyUntil: { $exists: false } }, { busyUntil: { $lte: now } }] },
        ],
      }, { $set: { busyUntil: new Date(now.getTime() + 5 * 60_000) } }, { returnDocument: "after" });
    },
    release: (event: MovieNight) => events.updateOne({ _id: event._id, busyUntil: event.busyUntil }, { $unset: { busyUntil: "" } }),
    beginCreation: (event: MovieNight) => events.updateOne({ _id: event._id, busyUntil: event.busyUntil }, {
      $set: { creationStarted: true }, $unset: { expiresAt: "" },
    }),
    attachEvent: (event: MovieNight, discordEventId: string) => events.updateOne({ _id: event._id, busyUntil: event.busyUntil }, {
      $set: { discordEventId }, $unset: { creationStarted: "" },
    }),
    publish: (event: MovieNight, announcementId: string) => events.updateOne({ _id: event._id, busyUntil: event.busyUntil, status: "draft" }, {
      $set: { announcementId, status: "scheduled" },
    }),
    deleteDraft: (guildId: string, id: string, organizerId: string) => events.deleteOne({
      _id: id, guildId, organizerId, status: "draft", discordEventId: { $exists: false },
      busyUntil: { $exists: false }, creationStarted: { $exists: false },
    }),
    async setStatus(guildId: string, discordEventId: string, status: "active" | "completed" | "cancelled") {
      const previous = status === "active" ? ["scheduled"] as const : upcoming;
      return events.findOneAndUpdate({ guildId, discordEventId, status: { $in: previous } },
        { $set: { status } }, { returnDocument: "after" });
    },
    list(guildId: string, period: "upcoming" | "past", page: number) {
      const status = period === "past" ? { $in: ["completed", "cancelled"] as const } : { $in: upcoming };
      return events.find({ guildId, status }).sort({ start: period === "past" ? -1 : 1, _id: 1 })
        .skip((page - 1) * movieNightsPerPage).limit(movieNightsPerPage + 1).toArray();
    },
    findUpcoming(guildId: string, query: string) {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return events.find({ guildId, status: { $in: upcoming }, ...(escaped ? { name: { $regex: escaped, $options: "i" } } : {}) })
        .sort({ start: 1, _id: 1 }).limit(25).toArray();
    },
    findUnfinished: (guildId: string) => events.find({ guildId, status: { $in: upcoming }, start: { $lte: new Date() } }).toArray(),
  };
}

export type MovieNightStore = Awaited<ReturnType<typeof createMovieNightStore>>;
