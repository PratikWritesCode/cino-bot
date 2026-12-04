import { REST, Routes } from "discord.js";
import { requireEnv } from "../config/env.js";
import { economyCommands } from "../modules/economy/index.js";
import { readStreamingConfig } from "../modules/streaming/config.js";
import { streamCommand } from "../modules/streaming/stream-command.js";

const applicationId = requireEnv("DISCORD_APPLICATION_ID");
const guildId = requireEnv("ECONOMY_GUILD_ID");
const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));

const commands = readStreamingConfig() ? [...economyCommands, streamCommand] : economyCommands;
for (const { data } of commands) {
  await rest.post(Routes.applicationGuildCommands(applicationId, guildId), { body: data.toJSON() });
  console.log(`Registered /${data.name} in guild ${guildId}.`);
}
