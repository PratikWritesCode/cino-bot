import { ApplicationCommandOptionType } from "discord.js";
import type { CommandInfo } from "../../discord/command.js";
import { createEmbed } from "../../helpers/create-embed.js";
import { defaultWatchRegion } from "../entertainment/services/title-search.js";

export interface HelpSection {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly emoji: string;
  readonly instructions?: string;
  readonly commands: readonly CommandInfo[];
  readonly tmdbCredits?: boolean;
  readonly compactSubcommands?: boolean;
}

export function createHelpCategoriesEmbed(sections: readonly HelpSection[]) {
  return createEmbed("Command guide")
    .setDescription("Choose a category to see its commands and examples.")
    .addFields(sections.map(({ title, description, emoji }) => ({ name: `${emoji} ${title}`, value: description })));
}

export function createHelpEmbed(section: HelpSection) {
  const fields = section.commands.flatMap(({ data, example }) => {
    const subcommands = data.toJSON().options?.filter((option) => option.type === ApplicationCommandOptionType.Subcommand);
    if (subcommands?.length) {
      if (section.compactSubcommands) {
        return [{ name: "Commands", value: subcommands.map(({ name, description }) => `\`/${data.name} ${name}\` · ${description}`).join("\n") }];
      }
      return subcommands.map(({ name, description }) => ({ name: `/${data.name} ${name}`, value: description }));
    }
    return [{ name: `/${data.name}`, value: example === `/${data.name}` ? data.description : `${data.description}\n\`${example}\`` }];
  });
  const description = [section.description, section.instructions];
  const embed = createEmbed(`${section.emoji} ${section.title}`).addFields(fields);

  if (section.tmdbCredits) {
    description.push(`Watch listings show availability in the ${defaultWatchRegion.name}.`);
    embed.setThumbnail("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Tmdb.new.logo.svg/330px-Tmdb.new.logo.svg.png")
      .addFields({
        name: "Credits",
        value: [
          "This product uses the TMDB API but is not endorsed or certified by TMDB.",
          "[The Movie Database](https://www.themoviedb.org) · [Logo source and license](https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg)",
        ].join("\n"),
      });
  }

  return embed.setDescription(description.filter(Boolean).join("\n\n"));
}
