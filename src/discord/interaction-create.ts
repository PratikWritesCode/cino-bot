import type { Interaction } from "discord.js";
import { embedMessage } from "../helpers/create-embed.js";
import { handleShiftGameButton, shiftGamePrefix } from "../modules/economy/commands/shift-game.js";
import { handleShopPurchase, shopPurchasePrefix } from "../modules/economy/commands/shop.js";
import { economyCommands } from "../modules/economy/index.js";
import { autocompleteRecommendationGenre, handleRecommendationInteraction, recommendationPrefix } from "../modules/entertainment/commands/recommend.js";
import { handleTrendingPage, handleTrendingPicker, trendingPrefix } from "../modules/entertainment/commands/trending.js";
import { TitleServiceUnavailableError } from "../modules/entertainment/services/title-search.js";
import { helpMenuId } from "../modules/help/help-button.js";
import { handleHelpInteraction } from "../modules/help/index.js";
import { handleStreamLeaderboardPage, streamCommand, streamLeaderboardPrefix } from "../modules/streaming/stream-command.js";
import { watchlistPrefix } from "../modules/watchlist/components.js";
import { handleWatchlistInteraction } from "../modules/watchlist/interactions.js";
import { commandsByName, getHelpSections, type CommandServices } from "./command-registry.js";

export async function handleInteraction(
  interaction: Interaction,
  services: CommandServices,
): Promise<void> {
  if (interaction.isAutocomplete()) {
    if (interaction.commandName === "recommend") await autocompleteRecommendationGenre(interaction);
    return;
  }
  if (!interaction.isButton() && !interaction.isStringSelectMenu() && !interaction.isChatInputCommand()) {
    return;
  }

  try {
    if (!interaction.isChatInputCommand()) {
      if (interaction.customId.startsWith(watchlistPrefix)) {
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
      } else if (interaction.isButton() && interaction.customId.startsWith(shiftGamePrefix)) {
        await handleShiftGameButton(interaction);
      } else if (interaction.isButton() && interaction.customId.startsWith(shopPurchasePrefix)) {
        await handleShopPurchase(interaction, services.economy);
      } else if (interaction.isButton() || interaction.customId === helpMenuId) {
        await handleHelpInteraction(interaction, await getHelpSections(services, interaction));
      }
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
      await interaction.followUp(reply);
    } else if (interaction.deferred) {
      await interaction.editReply({ ...reply, content: null });
    } else {
      await interaction.reply(reply);
    }
  }
}
