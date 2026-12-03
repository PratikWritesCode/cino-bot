import { ApplicationCommandOptionType } from "discord.js";
import type { CommandInfo } from "../../discord/command.js";
import { createEmbed } from "../../helpers/create-embed.js";
import { defaultWatchRegion } from "../entertainment/services/title-search.js";

export interface HelpSection {
  readonly title: string;
  readonly description: string;
  readonly commands: readonly CommandInfo[];
  readonly tmdbCredits?: boolean;
}

export function createHelpCategoriesEmbed(sections: readonly HelpSection[]) {
  return createEmbed("Command guide")
    .setDescription("Choose a category to see its commands and examples.")
    .addFields(sections.map(({ title, description }) => ({ name: title, value: description })));
}

export function createHelpEmbed(section: HelpSection, page: number, total: number) {
  const fields = section.commands.flatMap(({ data, example }) => {
    const subcommands = data.toJSON().options?.filter((option) => option.type === ApplicationCommandOptionType.Subcommand);
    if (subcommands?.length) {
      return subcommands.map(({ name, description }) => ({ name: `/${data.name} ${name}`, value: description }));
    }
    return [{ name: `/${data.name}`, value: example === `/${data.name}` ? data.description : `${data.description}\n\`${example}\`` }];
  });
  const embed = createEmbed(section.title)
    .addFields(fields)
    .setFooter({ text: `Command guide · Page ${page + 1} of ${total}` });

  if (section.tmdbCredits) {
    embed.setDescription(`Watch listings show availability in the ${defaultWatchRegion.name}.`)
      .setThumbnail("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Tmdb.new.logo.svg/330px-Tmdb.new.logo.svg.png")
      .addFields({
        name: "Credits",
        value: [
          "This product uses the TMDB API but is not endorsed or certified by TMDB.",
          "[The Movie Database](https://www.themoviedb.org) · [Logo source and license](https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg)",
        ].join("\n"),
      });
  }

  return embed;
}
