import { REST, Routes } from "discord.js";
import { requireEnv } from "../config/env.js";
import { readStreamingConfig } from "../modules/streaming/config.js";
import { streamCommand } from "../modules/streaming/stream-command.js";

const streaming = readStreamingConfig();
if (streaming) requireEnv("MONGODB_URI");
await import("./register-commands.js");

if (streaming) {
  const applicationId = requireEnv("DISCORD_APPLICATION_ID");
  const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));
  await rest.post(Routes.applicationGuildCommands(applicationId, streaming.guildId), { body: streamCommand.data.toJSON() });
  console.log(`Registered /${streamCommand.data.name} in guild ${streaming.guildId}.`);
}
