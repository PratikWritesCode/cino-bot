import { MongoServerError, type MongoClient } from "mongodb";
import type { WalletDocument } from "../economy/models/wallet.js";
import { dailyQuestion, nextTriviaQuestion, promptKey } from "./questions.js";

export const guildId = "882468775922917407";
export const channelId = "1583376130772045864";
export const reward = 100;
export const triviaPoints = 10;
type ActiveQuestion = NonNullable<ReturnType<typeof nextTriviaQuestion>> & { token: string };
interface Player {
  _id: string;
  active?: ActiveQuestion;
  used: string[];
  answered: number;
  correct: number;
  points: number;
}
const dayMs = 86_400_000;
const postOffset = (14 * 60 + 30) * 60_000; // 20:00 India time, UTC+05:30 year round.
export const roundDay = (now: number) => Math.floor((now - postOffset) / dayMs);
export const roundStart = (day: number) => day * dayMs + postOffset;

export type Round = NonNullable<ReturnType<typeof dailyQuestion>> & {
  _id: number;
  messageId?: string;
  leaseUntil?: Date;
};

// Only Film Cord hosts the daily question. Keep the score and balance on the same wallet.
type TriviaWallet = WalletDocument & {
  trivia?: { lastDay: number; answered: number; correct: number; lastChoice: number };
};

export function triviaStore(client: MongoClient) {
  const db = client.db("film_cord");
  const rounds = db.collection<Round>("trivia_rounds");
  const players = db.collection<Player>("trivia_players");
  const wallets = db.collection<TriviaWallet>("economy_global_wallets");
  return {
    rounds,
    async play(userId: string, token: string): Promise<ActiveQuestion | undefined> {
      // A second request resumes the pending question, including after a restart.
      for (;;) {
        const player = await players.findOne({ _id: userId });
        if (player?.active) return player.active;
        const question = nextTriviaQuestion(player?.used ?? []);
        if (!question) return;
        const active = { ...question, token };
        if (!player) {
          try {
            await players.insertOne({ _id: userId, active, used: [], answered: 0, correct: 0, points: 0 });
            return active;
          } catch (error) {
            if (error instanceof MongoServerError && error.code === 11000) continue;
            throw error;
          }
        }
        const result = await players.updateOne(
          { _id: userId, active: { $exists: false }, answered: player.answered },
          { $set: { active } },
        );
        if (result.matchedCount) return active;
      }
    },
    async submit(userId: string, token: string, choice: number) {
      const filter = { _id: userId, "active.token": token };
      const right = { $eq: ["$active.correct", choice] };
      // Consume the question and credit points in one conditional write.
      return players.findOneAndUpdate(filter, [
        { $set: {
          answered: { $add: ["$answered", 1] },
          correct: { $add: ["$correct", { $cond: [right, 1, 0] }] },
          points: { $add: ["$points", { $cond: [right, triviaPoints, 0] }] },
          used: { $concatArrays: ["$used", ["$active.questionId"]] },
        } },
        { $unset: "active" },
      ], { returnDocument: "before", projection: { active: 1, points: 1 } });
    },
    player: (userId: string) => players.findOne({ _id: userId }, { projection: { used: 0, active: 0 } }),
    topPlayers: () => players.find({ answered: { $gt: 0 } }, { projection: { used: 0, active: 0 } })
      .sort({ points: -1, answered: 1, _id: 1 }).limit(10).toArray(),
    async claimPost(day: number) {
      const now = new Date();
      const existing = await rounds.findOne({ _id: day });
      if (existing?.messageId || (existing?.leaseUntil && existing.leaseUntil > now)) return;
      const leaseUntil = new Date(now.getTime() + 90_000);
      if (!existing) {
        // Sparse indexes allow historical rounds that only stored the prompt.
        await rounds.createIndexes([
          { key: { questionId: 1 }, unique: true, sparse: true },
          { key: { promptKey: 1 }, unique: true, sparse: true },
        ]);
        const usedIds = new Set<string>();
        const usedPrompts = new Set<string>();
        for await (const row of rounds.find({}, { projection: { questionId: 1, prompt: 1 } })) {
          if (row.questionId) usedIds.add(row.questionId);
          usedPrompts.add(promptKey(row.prompt));
        }
        const question = dailyQuestion(usedIds, usedPrompts);
        if (!question) return "exhausted" as const;
        const round = { _id: day, ...question };
        try {
          await rounds.insertOne({ ...round, leaseUntil });
          return { round, retry: false };
        } catch (error) {
          if (error instanceof MongoServerError && error.code === 11000) return;
          throw error;
        }
      }
      const round = await rounds.findOneAndUpdate(
        { _id: day, messageId: { $exists: false }, leaseUntil: { $lte: now } },
        { $set: { leaseUntil } }, { returnDocument: "after" },
      );
      if (round) return { round, retry: true };
    },
    async answer(userId: string, round: Round, choice: number) {
      const correct = choice === round.correct;
      // A concurrent click or an older round cannot advance lastDay twice.
      const eligible = { $lt: [{ $ifNull: ["$trivia.lastDay", -1] }, round._id] };
      const increment = (field: string, amount: number) => ({
        $add: [{ $ifNull: [field, 0] }, { $cond: [eligible, amount, 0] }],
      });
      const write = () => wallets.findOneAndUpdate({ _id: userId }, [{ $set: {
        userId,
        balance: increment("$balance", correct ? reward : 0),
        "trivia.answered": increment("$trivia.answered", 1),
        "trivia.correct": increment("$trivia.correct", correct ? 1 : 0),
        "trivia.lastDay": { $cond: [eligible, round._id, "$trivia.lastDay"] },
        "trivia.lastChoice": { $cond: [eligible, choice, "$trivia.lastChoice"] },
      } }], { upsert: true, returnDocument: "before", projection: { trivia: 1 } });
      const prior = await write().catch((error: unknown) => {
        if (error instanceof MongoServerError && error.code === 11000) return write();
        throw error;
      });
      if (prior?.trivia && prior.trivia.lastDay >= round._id) return "duplicate";
      return correct ? "correct" : "incorrect";
    },
    async stats(userId: string) {
      return (await wallets.findOne({ _id: userId }, { projection: { trivia: 1 } }))?.trivia;
    },
    leaders: () => wallets.find({ "trivia.answered": { $gt: 0 } }, { projection: { trivia: 1 } })
      .sort({ "trivia.correct": -1, "trivia.answered": 1, _id: 1 }).limit(10).toArray(),
  };
}

export type TriviaStore = ReturnType<typeof triviaStore>;
