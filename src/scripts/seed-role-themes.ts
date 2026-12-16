import { requireEnv } from "../config/env.js";
import { connectMongoDatabase } from "../infrastructure/database/mongo-client.js";
import { seedThemes } from "../modules/role-colors/seed.js";
import { colorStore } from "../modules/role-colors/store.js";

const guildId = requireEnv("ECONOMY_GUILD_ID");
const client = await connectMongoDatabase(requireEnv("MONGODB_URI"));
try {
  await seedThemes(colorStore(client, guildId));
} finally {
  await client.close();
}
