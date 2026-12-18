import { MongoServerError, type Db, type MongoClient } from "mongodb";
import type { TitleSummary } from "../entertainment/services/title-search.js";
import type { ViewingStatus, Watchlist, WatchlistStore } from "./watchlist.js";

interface WatchlistEntry {
  _id: string;
  title: TitleSummary;
  favourite?: true;
  status?: ViewingStatus;
  watchedAt?: Date;
}

const collectionName = "watchlist_titles";
const membershipProjection = { favourite: 1, status: 1 };

function listsFor(entry: WatchlistEntry | null): Watchlist[] {
  const lists: Watchlist[] = [];
  if (entry?.favourite) lists.push("favourites");
  if (entry?.status) lists.push(entry.status);
  return lists;
}

function membership(list: Watchlist) {
  return list === "favourites" ? { favourite: true as const } : { status: list };
}

function listFilter(userId: string, list: Watchlist) {
  return { _id: { $regex: `^${userId}:` }, ...membership(list) };
}

async function importLegacyEntries(database: Db): Promise<void> {
  await database.collection("watchlist_entries").aggregate([
    {
      $match: {
        _id: /^[0-9]+:[0-9]+:(movie|tv):[0-9]+$/,
        $or: [{ favourite: true }, { status: { $in: ["watching", "wishlist", "watched"] } }],
      },
    },
    {
      $set: {
        key: { $split: ["$_id", ":"] },
        // Older records only have a timestamp for Watched. Keep the most advanced viewing status.
        statusPriority: { $indexOfArray: [["wishlist", "watching", "watched"], "$status"] },
      },
    },
    { $sort: { statusPriority: -1, watchedAt: -1, _id: 1 } },
    {
      $group: {
        _id: { $concat: [{ $arrayElemAt: ["$key", 1] }, ":", { $arrayElemAt: ["$key", 2] }, ":", { $arrayElemAt: ["$key", 3] }] },
        title: { $first: "$title" },
        status: { $first: "$status" },
        watchedAt: { $first: "$watchedAt" },
        favourite: { $max: { $eq: ["$favourite", true] } },
      },
    },
    {
      $project: {
        title: 1,
        status: { $ifNull: ["$status", "$$REMOVE"] },
        watchedAt: { $cond: [{ $eq: ["$status", "watched"] }, { $ifNull: ["$watchedAt", "$$REMOVE"] }, "$$REMOVE"] },
        favourite: { $cond: ["$favourite", true, "$$REMOVE"] },
      },
    },
    // A later startup must preserve changes and removals made under the new key.
    { $merge: { into: collectionName, on: "_id", whenMatched: "keepExisting", whenNotMatched: "insert" } },
  ]).toArray();
}

export async function createMongoWatchlistStore(client: MongoClient): Promise<WatchlistStore> {
  const database = client.db("film_cord");
  try {
    await importLegacyEntries(database);
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    await importLegacyEntries(database);
  }
  const entries = database.collection<WatchlistEntry>(collectionName);
  await entries.createIndex({ "title.mediaType": 1, "title.id": 1 });

  return {
    async memberships(userId, mediaType, id) {
      return listsFor(await entries.findOne(
        { _id: `${userId}:${mediaType}:${id}` }, { projection: membershipProjection },
      ));
    },

    async save(userId, list, title) {
      const filter = { _id: `${userId}:${title.mediaType}:${title.id}` };
      const update = list === "watched"
        ? [{ $set: {
          title: { $literal: title },
          status: "watched",
          watchedAt: { $cond: [{ $eq: ["$status", "watched"] }, "$watchedAt", "$$NOW"] },
        } }]
        : { $set: { title, ...membership(list) } };
      // Compare membership before this write, even when a repeat save refreshes title metadata.
      const write = () => entries.findOneAndUpdate(filter, update, {
        upsert: true, returnDocument: "before", projection: membershipProjection,
      });
      let previous;
      try {
        previous = await write();
      } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        previous = await write();
      }
      return listsFor(previous);
    },

    async otherSavers(userId, mediaType, id) {
      const rows = await entries.find({
        "title.mediaType": mediaType, "title.id": id,
        $or: [{ favourite: true }, { status: { $in: ["watching", "wishlist", "watched"] } }],
      }).project<{ _id: string }>({ _id: 1 }).toArray();
      // One entry per user and title, even when it is also a favourite.
      return rows.map(row => row._id.split(":")[0]!).filter(value => value !== userId && /^\d{17,20}$/.test(value)).sort();
    },

    async remove(userId, list, mediaType, id) {
      const filter = { _id: `${userId}:${mediaType}:${id}`, ...membership(list) };
      const result = await entries.updateOne(filter, {
        $unset: list === "favourites" ? { favourite: "" } : { status: "", watchedAt: "" },
      });
      return result.modifiedCount > 0;
    },

    count(userId, list) {
      return entries.countDocuments(listFilter(userId, list));
    },

    async list(userId, list, offset, limit) {
      const results = await entries.find(listFilter(userId, list))
        .sort({ _id: 1 })
        .skip(offset)
        .limit(limit)
        .toArray();
      return results.map(({ title, watchedAt }) => ({ ...title, watchedAt }));
    },

    async watchedIds(userId, mediaType, ids) {
      const results = await entries.find({
        _id: { $in: ids.map((id) => `${userId}:${mediaType}:${id}`) },
        status: "watched",
      }).project<{ title: { id: number } }>({ _id: 0, "title.id": 1 }).toArray();
      return results.map(({ title }) => title.id);
    },
  };
}
