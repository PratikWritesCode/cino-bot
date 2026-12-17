import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { embedMessage } from "../../../helpers/create-embed.js";
import type { WatchlistServices } from "../../watchlist/watchlist.js";
import { renderTitleReply } from "../embeds/title-embed.js";
import { resolveTitle, type EntertainmentServices, type MediaType } from "../services/title-search.js";

export function createTitleCommand(
  mediaType: MediaType,
  description: string,
  exampleTitle: string,
): Command<EntertainmentServices & Pick<WatchlistServices, "watchlistStore" | "getTitleDetails">> {
  return {
    data: new SlashCommandBuilder()
      .setName(mediaType)
      .setDescription(description)
      .addStringOption((option) =>
        option
          .setName("title")
          .setDescription("Choose a suggestion or enter a title to search.")
          .setAutocomplete(true)
          .setRequired(true)
          .setMaxLength(200),
      ),
    example: `/${mediaType} title:${exampleTitle}`,
    help: {
      instructions: [
        "Type at least two characters to see suggestions with years, or submit a title directly.",
        "Use **Save to list** when watchlists are enabled.",
      ],
    },
    async execute(interaction, services) {
      const { findLetterboxdUrl, watchlistStore } = services;
      const query = interaction.options.getString("title", true).trim();
      if (!query) {
        await interaction.reply(embedMessage("🔎 Title required", "Enter a title to search for."));
        return;
      }

      await interaction.deferReply();
      const result = await resolveTitle(services, mediaType, query);
      if (!result) {
        const label = mediaType === "movie" ? "movie" : "TV show";
        await interaction.editReply(embedMessage("🔎 No matching title", `I couldn’t find a matching ${label}. Try another title.`));
        return;
      }
      await interaction.editReply(await renderTitleReply(interaction, mediaType, result, findLetterboxdUrl, Boolean(watchlistStore)));
    },
  };
}
