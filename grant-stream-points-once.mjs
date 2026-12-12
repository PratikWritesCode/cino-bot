import { MongoClient } from "mongodb";

const guildId = "882468775922917407";
const day = "2026-12-12";
const batchId = "manual-stream-batch-20261212-3438-4825-1965";
const grants = [
  ["343809695431000074", 200],
  ["482507840238649347", 200],
  ["196543761134649345", 150],
];
const userIdArg = process.argv[2];
const selected = userIdArg ? grants.filter(([userId]) => userId === userIdArg) : grants;
if (!selected.length) throw new Error("Choose a user ID from the original batch.");

if (process.env.ECONOMY_GUILD_ID !== guildId || !process.env.MONGODB_URI) {
  throw new Error("Run with the production .env for Film Cord.");
}

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
const deadline = setTimeout(() => {
  console.error("Atlas did not confirm the grant within 12 seconds.");
  process.exit(1);
}, 12000);
try {
  await client.connect();
  const days = client.db("film_cord").collection("stream_days");
  const timestamp = new Date();
  async function applyGrants(session) {
    const totals = [];
    for (const [userId, amount] of selected) {
      const id = `${batchId}-${userId}`;
      const priorGrants = { $ifNull: ["$manualGrants", []] };
      const priorPoints = { $ifNull: ["$durationPoints", 0] };
      const applied = { $in: [id, { $ifNull: ["$manualGrants.id", []] }] };
      const filter = { _id: `${guildId}:${userId}:${day}` };
      const record = await days.findOneAndUpdate(filter, [{ $set: {
        guildId, userId, day,
        durationPoints: { $cond: [applied, priorPoints, { $add: [priorPoints, amount] }] },
        manualGrants: { $cond: [applied, priorGrants, {
          $concatArrays: [priorGrants, [{ id, points: amount, at: timestamp }]],
        }] },
      } }], { session, upsert: true, returnDocument: "after" });
      if (record?.manualGrants?.find((grant) => grant.id === id)?.points !== amount) {
        throw new Error(`Could not verify the grant for ${userId}.`);
      }
      totals.push({ userId, grant: amount, total: record.durationPoints + (record.streams?.length ?? 0) * 100 });
    }
    return totals;
  }
  const receipt = userIdArg
    ? await applyGrants()
    : await client.withSession((session) => session.withTransaction(() => applyGrants(session)));
  console.log(`Verified production stream grants for ${day}.`);
  console.table(receipt);
} catch (error) {
  console.error(`The batch could not be confirmed (${error.name}).`);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await client.close();
}
