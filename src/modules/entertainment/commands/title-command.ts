import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createTitleReply } from "../embeds/title-embed.js";
import { defaultWatchRegion, watchRegionName, type EntertainmentServices, type MediaType } from "../services/title-search.js";

export function createTitleCommand(
  mediaType: MediaType,
  description: string,
  exampleTitle: string,
): Command<EntertainmentServices> {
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
      )
      .addStringOption((option) =>
        option
          .setName("region")
          .setDescription("Two-letter country code for streaming (defaults to IN)")
          .setMinLength(2)
          .setMaxLength(2),
      ),
    example: `/${mediaType} title:${exampleTitle}`,
    async execute(interaction, { searchTitle }) {
      const query = interaction.options.getString("title", true).trim();
      if (!query) {
        await interaction.reply("Enter a title to search for.");
        return;
      }

      const region = interaction.options.getString("region")?.trim().toUpperCase() ?? defaultWatchRegion;
      const regionName = watchRegionName(region);
      if (!regionName) {
        await interaction.reply("Enter a two-letter country code for `region`, such as `IN`, `US`, or `GB`.");
        return;
      }

      await interaction.deferReply();
      const result = await searchTitle(mediaType, query, region);
      if (!result) {
        const label = mediaType === "movie" ? "movie" : "TV show";
        await interaction.editReply(`I couldn't find a matching ${label}. Try another title.`);
        return;
      }
      await interaction.editReply(createTitleReply(mediaType, result, regionName));
    },
  };
}
