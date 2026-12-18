import { REST, Routes } from "discord.js";
import { optionalEnv, requireEnv } from "../config/env.js";
import { movieNightCommand } from "../modules/movie-night/command.js";
import { readMovieNightConfig } from "../modules/movie-night/config.js";
import { readStreamingConfig } from "../modules/streaming/config.js";
import { streamCommand } from "../modules/streaming/stream-command.js";
import { colorThemeCommand } from "../modules/role-colors/command.js";
import { guildId as triviaGuildId } from "../modules/trivia/store.js";
import { dailyTriviaCommand } from "../modules/trivia/trivia.js";
import { triviaCommand } from "../modules/trivia/play.js";

const movieNightOnly = process.argv.includes("--movienight", 2);
const guildId = movieNightOnly ? requireEnv("ECONOMY_GUILD_ID") : optionalEnv("ECONOMY_GUILD_ID");
const commands = movieNightOnly ? [movieNightCommand] : [
  ...(guildId === triviaGuildId && optionalEnv("MONGODB_URI") ? [triviaCommand, dailyTriviaCommand] : []),
  ...(guildId && optionalEnv("MONGODB_URI") ? [colorThemeCommand] : []),
  ...(readStreamingConfig() ? [streamCommand] : []),
  ...(readMovieNightConfig() ? [movieNightCommand] : []),
];

if (guildId && commands.length) {
  requireEnv("MONGODB_URI");
  const applicationId = requireEnv("DISCORD_APPLICATION_ID");
  const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));
  for (const command of commands) {
    await rest.post(Routes.applicationGuildCommands(applicationId, guildId), { body: command.data.toJSON() });
    console.log(`Registered /${command.data.name} in guild ${guildId}.`);
  }
} else {
  console.log("No guild commands are configured.");
}
