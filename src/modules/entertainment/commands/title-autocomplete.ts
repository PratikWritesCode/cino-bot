import { setTimeout as delay } from "node:timers/promises";
import type { AutocompleteInteraction } from "discord.js";
import { titleChoices, type TitleDiscovery } from "../services/title-search.js";

const latest = new Map<string, symbol>();
let nextReplyWarning = 0;

export async function respondWithTitles(
  interaction: AutocompleteInteraction, query: string, lookup: TitleDiscovery["searchMovieSuggestions"],
) {
  const key = [interaction.guildId, interaction.channelId, interaction.user?.id,
    interaction.commandName, interaction.options.getFocused(true).name].join(":");
  const request = Symbol();
  const deadline = (interaction.createdTimestamp ?? Date.now()) + 1500;
  latest.set(key, request);
  try {
    if (query.length >= 2 && deadline - Date.now() > 200) await delay(180);
    const choices = latest.get(key) === request
      ? await titleChoices(query, lookup, Math.min(1300, deadline - Date.now())) : [];
    await interaction.respond(latest.get(key) === request ? choices : []);
  } catch (error) {
    if (Date.now() >= nextReplyWarning) {
      nextReplyWarning = Date.now() + 30_000;
      const code = error instanceof Error && "code" in error ? error.code : "unknown";
      console.warn("Could not send title suggestions.", interaction.commandName, code,
        error instanceof Error ? error.message : "");
    }
  } finally {
    if (latest.get(key) === request) latest.delete(key);
  }
}
