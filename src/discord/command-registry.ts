import { economyCommands, economyCurrencyEmoji, economyCurrencyName, type EconomyServices } from "../modules/economy/index.js";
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

export function getHelpSections(includeEconomy: boolean): HelpSections {
  return [
    { title: "Getting started", description: "Check whether Cino Bot is online or open the command guide.", commands: general },
    { title: "Movies & TV", description: "Look up titles, find trailers, and see where to watch.", commands: entertainmentCommands, tmdbCredits: true },
    { title: "Watchlists", description: "Keep personal lists of movies and TV shows, and share them in the channel.", commands: watchlistCommands },
    ...(includeEconomy ? [{
      title: `${economyCurrencyEmoji} ${economyCurrencyName} economy`,
      description: "Claim rewards, check your balance, and view the server leaderboard.",
      commands: economyCommands,
    }] : []),
  ];
}
