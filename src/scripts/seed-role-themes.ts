import { requireEnv } from "../config/env.js";
import { connectMongoDatabase } from "../infrastructure/database/mongo-client.js";
import { seedThemes } from "../modules/role-colors/seed.js";
import { colorStore } from "../modules/role-colors/store.js";
import { themeNames, type Theme } from "../modules/role-colors/palettes.js";

const [mode, key, ...extra] = process.argv.slice(2);
if ((mode !== undefined && mode !== "--sync") || extra.length || (key !== undefined && !Object.hasOwn(themeNames, key))) {
  throw new Error(`Run npm run sync:role-themes for all presets or append -- followed by one of: ${Object.keys(themeNames).join(", ")}.`);
}
const guildId = requireEnv("ECONOMY_GUILD_ID");
const client = await connectMongoDatabase(requireEnv("MONGODB_URI"));
try {
  await seedThemes(colorStore(client, guildId), { sync: mode === "--sync", key: key as Theme | undefined });
} finally {
  await client.close();
}
