import type { BaseInteraction } from "discord.js";
import { economyCommands, economyCurrencyName, getEconomyCurrencyEmoji, type EconomyServices } from "../modules/economy/index.js";
import { entertainmentCommands, type EntertainmentServices } from "../modules/entertainment/index.js";
import { generalCommands } from "../modules/general/index.js";
import { createHelpCommand, type HelpSections } from "../modules/help/index.js";
import { watchlistCommands } from "../modules/watchlist/commands.js";
import type { WatchlistServices } from "../modules/watchlist/watchlist.js";
import type { Command } from "./command.js";

export type CommandServices = EntertainmentServices & WatchlistServices & { economy?: EconomyServices };

const general = [createHelpCommand(getHelpSections), ...generalCommands];

export const commands: readonly Command<CommandServices>[] = [
  ...general,
  ...entertainmentCommands,
  ...watchlistCommands,
];

export const commandsByName = new Map(commands.map((command) => [command.data.name, command]));

export async function getHelpSections(includeEconomy: boolean, interaction?: BaseInteraction): Promise<HelpSections> {
  return [
    {
      id: "general", title: "Getting started", emoji: "📘",
      description: "Check whether Cino Bot is online or open the command guide.", commands: general,
    },
    {
      id: "entertainment", title: "Movies & TV", emoji: "🎬",
      description: "Look up titles, find trailers, and see where to watch.", commands: entertainmentCommands, tmdbCredits: true,
    },
    {
      id: "watchlists", title: "Watchlists", emoji: "📋",
      description: "Keep personal lists of movies and TV shows, and share them in the channel.",
      instructions: "Run a list command by itself to see your list. Use `user` to view someone else's or `add` to find and save a title. You can also use **Save to list** on movie and TV results.",
      commands: watchlistCommands,
    },
    ...(includeEconomy ? [{
      id: "economy", title: `${economyCurrencyName} economy`, emoji: await getEconomyCurrencyEmoji(interaction),
      description: "Earn coins and XP, unlock studio jobs, and see the server leaderboard.",
      commands: economyCommands,
      compactSubcommands: true,
    }] : []),
  ];
}
