import { MessageFlags, type Interaction } from "discord.js";
import { autocompleteTheme, colorThemeCommand } from "../modules/role-colors/command.js";
import { embedMessage } from "../helpers/create-embed.js";
import { handleShiftGameButton, shiftGamePrefix } from "../modules/economy/commands/shift-game.js";
import { handleShopPurchase, shopPurchasePrefix } from "../modules/economy/commands/shop.js";
import { economyCommands } from "../modules/economy/index.js";
import { autocompleteRecommendationGenre, handleRecommendationInteraction, recommendationPrefix } from "../modules/entertainment/commands/recommend.js";
import { handleTrendingPage, handleTrendingPicker, trendingPrefix } from "../modules/entertainment/commands/trending.js";
import { respondWithTitles } from "../modules/entertainment/commands/title-autocomplete.js";
import { TitleServiceUnavailableError } from "../modules/entertainment/services/title-search.js";
import { helpMenuId } from "../modules/help/help-button.js";
import { handleHelpInteraction } from "../modules/help/index.js";
import { autocompleteMovieNight, handleMovieNightButton, movieNightCommand } from "../modules/movie-night/command.js";
import { movieNightPrefix } from "../modules/movie-night/messages.js";
import { handleStreamLeaderboardPage, streamCommand, streamLeaderboardPrefix } from "../modules/streaming/stream-command.js";
import { watchlistPrefix } from "../modules/watchlist/components.js";
import { handleWatchlistInteraction } from "../modules/watchlist/interactions.js";
import { guildId as triviaGuildId } from "../modules/trivia/store.js";
import { answerTrivia, dailyTriviaCommand, triviaPrefix } from "../modules/trivia/trivia.js";
import { handlePlayButton, playPrefix, triviaCommand } from "../modules/trivia/play.js";
import { commandsByName, getHelpSections, type CommandServices } from "./command-registry.js";

export async function handleInteraction(
  interaction: Interaction,
  services: CommandServices,
): Promise<void> {
  if (interaction.isAutocomplete()) {
    if (interaction.commandName === "movie" || interaction.commandName === "tv") {
      const lookup = interaction.commandName === "movie" ? services.searchMovieSuggestions : services.searchTvSuggestions;
      await respondWithTitles(interaction, interaction.options.getFocused().trim(), lookup);
      return;
    }
    if (interaction.commandName === colorThemeCommand.data.name) await autocompleteTheme(interaction, services.roleColors);
    if (interaction.commandName === "recommend") await autocompleteRecommendationGenre(interaction);
    if (interaction.commandName === movieNightCommand.data.name) await autocompleteMovieNight(interaction, services.movieNight);
    return;
  }
  if (!interaction.isButton() && !interaction.isStringSelectMenu() && !interaction.isChatInputCommand()) {
    return;
  }

  try {
    if (!interaction.isChatInputCommand()) {
      if (interaction.isButton() && interaction.customId.startsWith(playPrefix)) {
        await handlePlayButton(interaction, services.trivia);
      } else if (interaction.isButton() && interaction.customId.startsWith(triviaPrefix)) {
        await answerTrivia(interaction, services.trivia);
      } else if (interaction.customId.startsWith(watchlistPrefix)) {
        await handleWatchlistInteraction(interaction, services);
      } else if (interaction.customId.startsWith(recommendationPrefix)) {
        await handleRecommendationInteraction(interaction, services);
      } else if (interaction.customId.startsWith(trendingPrefix)) {
        if (interaction.isButton()) {
          await handleTrendingPage(interaction, services);
        } else {
          await handleTrendingPicker(interaction, services);
        }
      } else if (interaction.isButton() && interaction.customId.startsWith(streamLeaderboardPrefix)) {
        await handleStreamLeaderboardPage(interaction, services.streaming);
      } else if (interaction.isButton() && interaction.customId.startsWith(movieNightPrefix)) {
        await handleMovieNightButton(interaction, services.movieNight);
      } else if (interaction.isButton() && interaction.customId.startsWith(shiftGamePrefix)) {
        await handleShiftGameButton(interaction);
      } else if (interaction.isButton() && interaction.customId.startsWith(shopPurchasePrefix)) {
        await handleShopPurchase(interaction, services.economy);
      } else if (interaction.isButton() || interaction.customId === helpMenuId) {
        await handleHelpInteraction(interaction, await getHelpSections(services, interaction));
      }
      return;
    }

    const trivia = [triviaCommand, dailyTriviaCommand].find(command => command.data.name === interaction.commandName);
    if (trivia && services.trivia && interaction.guildId === triviaGuildId) {
      await trivia.execute(interaction, services.trivia);
      return;
    }
    if (interaction.commandName === colorThemeCommand.data.name) {
      await colorThemeCommand.execute(interaction, services.roleColors);
      return;
    }
    const command = commandsByName.get(interaction.commandName);
    if (command) {
      await command.execute(interaction, services);
      return;
    }

    const streaming = services.streaming;
    if (streaming && streaming.guildId === interaction.guildId && interaction.commandName === streamCommand.data.name) {
      await streamCommand.execute(interaction, streaming);
      return;
    }

    const movieNight = services.movieNight;
    if (interaction.commandName === movieNightCommand.data.name) {
      if (movieNight && movieNight.guildId === interaction.guildId) {
        await movieNightCommand.execute(interaction, movieNight);
      } else {
        await interaction.reply({ content: "Movie nights are not configured in this server.", flags: MessageFlags.Ephemeral });
      }
      return;
    }

    const economy = services.economy;
    if (economy && interaction.guildId) {
      const economyCommand = economyCommands.find(({ data }) => data.name === interaction.commandName);
      if (economyCommand) {
        await economyCommand.execute(interaction, economy);
        return;
      }
    }

    await interaction.reply(embedMessage("⚠️ Command unavailable", "Use `/help` to see the commands available here."));
  } catch (error) {
    console.error("Interaction failed.", error instanceof Error ? error.message : "");

    const reply = error instanceof TitleServiceUnavailableError
      ? embedMessage("⚠️ TMDB unavailable", "Title lookups are temporarily unavailable. Try again in a moment.")
      : embedMessage("⚠️ Request incomplete", "Cino Bot couldn’t complete that request. Try again in a moment.");
    if (interaction.replied) {
      const isMovieNight = interaction.isChatInputCommand() && interaction.commandName === movieNightCommand.data.name
        || interaction.isButton() && interaction.customId.startsWith(movieNightPrefix);
      await interaction.followUp(isMovieNight ? { ...reply, flags: MessageFlags.Ephemeral } : reply);
    } else if (interaction.deferred) {
      await interaction.editReply({ ...reply, content: null });
    } else {
      await interaction.reply(reply);
    }
  }
}
