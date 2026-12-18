import { PermissionFlagsBits, type BaseInteraction } from "discord.js";
import { messageCommand } from "../modules/general/commands/message.js";
import { economyCommands, economyCurrencyName, getEconomyCurrencyEmoji, type EconomyServices } from "../modules/economy/index.js";
import { entertainmentCommands, type EntertainmentServices } from "../modules/entertainment/index.js";
import { generalCommands } from "../modules/general/index.js";
import { createHelpCommand, type HelpSections } from "../modules/help/index.js";
import { movieNightCommand, type MovieNightServices } from "../modules/movie-night/command.js";
import { streamCommand, type StreamingServices } from "../modules/streaming/stream-command.js";
import { watchlistCommands } from "../modules/watchlist/commands.js";
import type { WatchlistServices } from "../modules/watchlist/watchlist.js";
import type { Command } from "./command.js";
import type { ColorServices } from "../modules/role-colors/store.js";
import { guildId as triviaGuildId, type TriviaStore } from "../modules/trivia/store.js";
import { dailyTriviaCommand } from "../modules/trivia/trivia.js";
import { triviaCommand } from "../modules/trivia/play.js";

export type CommandServices = EntertainmentServices & WatchlistServices & {
  trivia?: TriviaStore;
  roleColors?: ColorServices;
  economy?: EconomyServices;
  streaming?: StreamingServices;
  movieNight?: MovieNightServices;
};

export function triviaCommandsForGuild(guildId: string | null) {
  if (!guildId) return [];
  return guildId === triviaGuildId ? [triviaCommand, dailyTriviaCommand] : [triviaCommand];
}

const general = [createHelpCommand(getHelpSections), ...generalCommands];

export const commands: readonly Command<CommandServices>[] = [
  ...general,
  messageCommand,
  ...entertainmentCommands,
  ...watchlistCommands,
];

export const commandsByName = new Map(commands.map((command) => [command.data.name, command]));

export async function getHelpSections(
  { economy, streaming, movieNight, trivia }: Pick<CommandServices, "economy" | "streaming" | "movieNight" | "trivia">,
  interaction: BaseInteraction,
): Promise<HelpSections> {
  return [
    {
      id: "general", title: "Getting started", emoji: "📘",
      description: "View server information, check Cino Bot’s status or open the command guide.",
      commands: interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ? [...general, messageCommand] : general,
    },
    {
      id: "entertainment", title: "Movies & TV", emoji: "🎬",
      description: "Look up titles, browse trending charts, and get recommendations.", commands: entertainmentCommands, tmdbCredits: true,
    },
    {
      id: "watchlists", title: "Watchlists", emoji: "📋",
      description: "Keep personal lists of movies and TV shows, and share them in the channel.",
      instructions: "Run a list command by itself to see your list. Use `user` to view someone else's or `add` to find and save a title. You can also use **Save to list** on movie and TV results.",
      commands: watchlistCommands,
    },
    ...(economy && interaction.guildId ? [{
      id: "economy", title: `${economyCurrencyName} economy`, emoji: await getEconomyCurrencyEmoji(interaction),
      description: "Earn coins, hunt for loot, buy gear, and see the global leaderboards.",
      commands: economyCommands,
      compactSubcommands: true,
    }] : []),
    ...(trivia && interaction.guildId ? [{
      id: "trivia", title: "Trivia", emoji: "🎯", description: interaction.guildId === triviaGuildId
        ? "Play anytime for 10 points per correct answer or join Daily Trivia at 8 PM India time for 100 Cine Coins."
        : "Play for 10 points per correct answer and view the global trivia leaderboard.",
      commands: triviaCommandsForGuild(interaction.guildId), compactSubcommands: true,
    }] : []),
    ...(streaming && streaming.guildId === interaction.guildId ? [{
      id: "streaming", title: "Movie hosting", emoji: "🎥",
      description: "Earn points for time spent hosting movie streams.",
      commands: [streamCommand],
      compactSubcommands: true,
    }] : []),
    ...(movieNight && movieNight.guildId === interaction.guildId ? [{
      id: "movie-night", title: "Movie nights", emoji: "🎬", description: "Browse or schedule server movie nights.",
      commands: [movieNightCommand], compactSubcommands: true,
    }] : []),
  ];
}
