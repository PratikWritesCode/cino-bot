import { ActivityType, Client, Events, GatewayIntentBits } from "discord.js";
import { optionalEnv, requireEnv } from "./config/env.js";
import { handleInteraction } from "./discord/interaction-create.js";
import { connectMongoDatabase } from "./infrastructure/database/mongo-client.js";
import { findLetterboxdUrl } from "./infrastructure/letterboxd/client.js";
import { createTmdbClient } from "./infrastructure/tmdb/client.js";
import { colorStore } from "./modules/role-colors/store.js";
import { seedThemes } from "./modules/role-colors/seed.js";
import { createMongoWalletStore } from "./modules/economy/index.js";
import { readMovieNightConfig } from "./modules/movie-night/config.js";
import { trackMovieNightLifecycle } from "./modules/movie-night/lifecycle.js";
import { createMovieNightStore } from "./modules/movie-night/store.js";
import { readStreamingConfig } from "./modules/streaming/config.js";
import { createStreamStore } from "./modules/streaming/stream-store.js";
import { createStreamUpdates } from "./modules/streaming/stream-updates.js";
import { trackStreams } from "./modules/streaming/track-streams.js";
import { createMongoWatchlistStore } from "./modules/watchlist/mongo-watchlist-store.js";
import { guildId as triviaGuildId, triviaStore } from "./modules/trivia/store.js";
import { scheduleTrivia } from "./modules/trivia/trivia.js";

const token = requireEnv("DISCORD_TOKEN");
const streamingConfig = readStreamingConfig();
const movieNightConfig = readMovieNightConfig();
const tmdb = createTmdbClient(requireEnv("TMDB_READ_ACCESS_TOKEN"));
const mongoUri = streamingConfig || movieNightConfig ? requireEnv("MONGODB_URI") : optionalEnv("MONGODB_URI");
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

const configuredGuild = optionalEnv("ECONOMY_GUILD_ID");
const services = {
  trivia: mongoClient ? triviaStore(mongoClient) : undefined,
  roleColors: configuredGuild && mongoClient
    ? colorStore(mongoClient, configuredGuild)
    : undefined,
  ...tmdb,
  findLetterboxdUrl,
  watchlistStore,
  economy: mongoClient ? { wallets: await createMongoWalletStore(mongoClient) } : undefined,
  movieNight: movieNightConfig && mongoClient
    ? { ...movieNightConfig, ...tmdb, findLetterboxdUrl, store: await createMovieNightStore(mongoClient) }
    : undefined,
  streaming: streamingConfig && mongoClient
    ? { ...streamingConfig, store: await createStreamStore(mongoClient, streamingConfig.guildId) }
    : undefined,
};
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildExpressions,
    ...(services.streaming ? [GatewayIntentBits.GuildVoiceStates] : []),
    ...(services.movieNight ? [GatewayIntentBits.GuildScheduledEvents] : []),
  ],
  presence: {
    activities: [{ type: ActivityType.Watching, name: "Film Cord" }],
  },
});

if (services.trivia && configuredGuild === triviaGuildId) scheduleTrivia(client, services.trivia);

if (services.roleColors) {
  await seedThemes(services.roleColors, { initial: true }).catch(() => {
    console.warn("Could not initialize role themes. Run npm run seed:role-themes to retry.");
  });
}

if (services.movieNight) {
  trackMovieNightLifecycle(client, services.movieNight.guildId, services.movieNight.store);
}

if (services.streaming) {
  const { streaming } = services;
  const announce = createStreamUpdates(client, streaming, streaming.store);
  const stopTracking = trackStreams(client, streaming, streaming.store, announce);
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await stopTracking();
    await client.destroy();
    await mongoClient?.close();
    process.exit(0);
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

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
