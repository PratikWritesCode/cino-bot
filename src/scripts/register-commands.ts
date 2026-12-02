import { REST, Routes } from "discord.js";
import { requireEnv } from "../config/env.js";
import { commands } from "../discord/command-registry.js";

const applicationId = requireEnv("DISCORD_APPLICATION_ID");
const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));

await rest.put(Routes.applicationCommands(applicationId), {
  body: commands.map(({ data }) => data.toJSON()),
});
console.log(`Registered ${commands.length} global slash commands.`);
