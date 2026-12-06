import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { embedMessage } from "../../../helpers/create-embed.js";
import type { WatchlistServices } from "../../watchlist/watchlist.js";
import { renderTitleReply } from "../embeds/title-embed.js";
import type { EntertainmentServices, MediaType } from "../services/title-search.js";

export function createTitleCommand(
  mediaType: MediaType,
  description: string,
  exampleTitle: string,
): Command<EntertainmentServices & Pick<WatchlistServices, "watchlistStore">> {
  return {
    data: new SlashCommandBuilder()
      .setName(mediaType)
      .setDescription(description)
      .addStringOption((option) =>
        option
          .setName("title")
          .setDescription("The title to search for")
          .setRequired(true)
          .setMaxLength(200),
      ),
    example: `/${mediaType} title:${exampleTitle}`,
    help: {
      instructions: [
        "Enter a title to see details, cast, a trailer, and watch listings when available.",
        "Use **Save to list** when watchlists are enabled.",
      ],
    },
    async execute(interaction, { searchTitle, findLetterboxdUrl, watchlistStore }) {
      const query = interaction.options.getString("title", true).trim();
      if (!query) {
        await interaction.reply(embedMessage("🔎 Title required", "Enter a title to search for."));
        return;
      }

      await interaction.deferReply();
      const result = await searchTitle(mediaType, query);
      if (!result) {
        const label = mediaType === "movie" ? "movie" : "TV show";
        await interaction.editReply(embedMessage("🔎 No matching title", `I couldn’t find a matching ${label}. Try another title.`));
        return;
      }
      await interaction.editReply(await renderTitleReply(interaction, mediaType, result, findLetterboxdUrl, Boolean(watchlistStore)));
    },
  };
}
