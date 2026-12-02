import { Client, Events, GatewayIntentBits } from "discord.js";
import { optionalEnv, requireEnv } from "./config/env.js";
import { handleInteraction } from "./discord/interaction-create.js";
import { connectMongoDatabase } from "./infrastructure/database/mongo-client.js";
import { createTmdbSearch } from "./infrastructure/tmdb/client.js";
import { createMongoWalletStore } from "./modules/economy/index.js";

const token = requireEnv("DISCORD_TOKEN");
const guildId = optionalEnv("ECONOMY_GUILD_ID");
const searchTitle = createTmdbSearch(requireEnv("TMDB_READ_ACCESS_TOKEN"));
const mongoClient = guildId ? await connectMongoDatabase(requireEnv("MONGODB_URI")) : undefined;

if (mongoClient) {
  console.log("Connected to MongoDB for the economy.");
}

const services = {
  searchTitle,
  economy: guildId && mongoClient ? { guildId, wallets: createMongoWalletStore(mongoClient) } : undefined,
};
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Cino Bot is online as ${readyClient.user.tag}.`);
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
