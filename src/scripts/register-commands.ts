import { ApplicationCommandType, REST, Routes, type RESTGetAPIApplicationGuildCommandsResult } from "discord.js";
import { optionalEnv, requireEnv } from "../config/env.js";
import { commands } from "../discord/command-registry.js";
import { triviaCommand } from "../modules/trivia/play.js";
import { economyCommand, economyCommands } from "../modules/economy/index.js";

const applicationId = requireEnv("DISCORD_APPLICATION_ID");
const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));
const hasMongo = Boolean(optionalEnv("MONGODB_URI"));
const globalCommands = hasMongo ? [...commands, ...economyCommands, triviaCommand] : commands;

await rest.put(Routes.applicationCommands(applicationId), {
  body: globalCommands.map(({ data }) => data.toJSON()),
});
console.log(`Registered ${globalCommands.length} global slash commands.`);

const guildId = optionalEnv("ECONOMY_GUILD_ID");
if (guildId) {
  const guildCommands = await rest.get(Routes.applicationGuildCommands(applicationId, guildId)) as RESTGetAPIApplicationGuildCommandsResult;
  for (const command of guildCommands) {
    const migrated = command.name === economyCommand.data.name ||
      (hasMongo && command.name === triviaCommand.data.name);
    if (command.type === ApplicationCommandType.ChatInput && migrated) {
      await rest.delete(Routes.applicationGuildCommand(applicationId, guildId, command.id));
      console.log(`Removed the guild registration of /${command.name} in guild ${guildId}.`);
    }
  }
}
