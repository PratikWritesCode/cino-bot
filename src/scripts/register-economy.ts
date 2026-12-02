import { REST, Routes } from "discord.js";
import { requireEnv } from "../config/env.js";
import { economyCommands } from "../modules/economy/index.js";

const applicationId = requireEnv("DISCORD_APPLICATION_ID");
const guildId = requireEnv("ECONOMY_GUILD_ID");
const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));

for (const { data } of economyCommands) {
  await rest.post(Routes.applicationGuildCommands(applicationId, guildId), { body: data.toJSON() });
  console.log(`Registered /${data.name} in guild ${guildId}.`);
}
