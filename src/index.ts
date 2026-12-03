import { ActivityType, Client, Events, GatewayIntentBits } from "discord.js";
import { optionalEnv, requireEnv } from "./config/env.js";
import { handleInteraction } from "./discord/interaction-create.js";
import { connectMongoDatabase } from "./infrastructure/database/mongo-client.js";
import { findLetterboxdUrl } from "./infrastructure/letterboxd/client.js";
import { createTmdbClient } from "./infrastructure/tmdb/client.js";
import { createMongoWalletStore } from "./modules/economy/index.js";
import { createMongoWatchlistStore } from "./modules/watchlist/mongo-watchlist-store.js";

const token = requireEnv("DISCORD_TOKEN");
const guildId = optionalEnv("ECONOMY_GUILD_ID");
const tmdb = createTmdbClient(requireEnv("TMDB_READ_ACCESS_TOKEN"));
const mongoUri = guildId ? requireEnv("MONGODB_URI") : optionalEnv("MONGODB_URI");
const mongoClient = mongoUri ? await connectMongoDatabase(mongoUri) : undefined;

if (mongoClient) {
  console.log("Connected to MongoDB.");
}

const watchlistStore = mongoClient
  ? await createMongoWatchlistStore(mongoClient).catch((error: unknown) => {
      console.error("Could not initialize watchlists.", error instanceof Error ? error.message : "");
      return undefined;
    })
  : undefined;

const services = {
  ...tmdb,
  findLetterboxdUrl,
  watchlistStore,
  economy: guildId && mongoClient ? { guildId, wallets: createMongoWalletStore(mongoClient) } : undefined,
};
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildExpressions],
  presence: {
    activities: [{ type: ActivityType.Watching, name: "Film Cord" }],
  },
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Cino Bot is online as ${readyClient.user.tag}.`);
  void readyClient.application.emojis.fetch().catch((error: unknown) => {
    console.warn("Could not load application emojis.", error instanceof Error ? error.message : "");
  });
});

client.on(Events.Error, (error) => console.error("Discord client error.", error.message));
client.on(Events.InteractionCreate, (interaction) => {
  void handleInteraction(interaction, services).catch((error: unknown) => {
    console.error("Could not send an interaction response.", error instanceof Error ? error.message : "");
  });
});

try {
  await client.login(token);
} catch (error) {
  await mongoClient?.close();
  throw error;
}
