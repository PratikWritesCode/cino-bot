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
  return createEmbed("📘 Command guide")
    .setDescription("Choose a category to see its commands and examples.")
    .addFields(sections.map(({ title, description, emoji }) => ({ name: `${emoji} ${title}`, value: description })));
}

export function createHelpEmbed(section: HelpSection, command?: CommandInfo) {
  const fields = (command ? [command] : section.commands).flatMap(({ data, example, help }) => {
    const subcommands = data.toJSON().options?.filter((option) => option.type === ApplicationCommandOptionType.Subcommand);
    if (subcommands?.length) {
      if (section.compactSubcommands) {
        return [{ name: "Commands", value: subcommands.map(({ name, description }) => `\`/${data.name} ${name}\` · ${description}`).join("\n") }];
      }
      return subcommands.map(({ name, description }) => ({ name: `/${data.name} ${name}`, value: description }));
    }
    const examples = help ? [example, ...(help.examples ?? [])] : example === `/${data.name}` ? [] : [example];
    const value = [
      ...(help?.instructions ?? [data.description]),
      ...examples.map((item) => `\`${item}\``),
    ].join("\n");
    return [{ name: `/${data.name}`, value }];
  });
  const description = command ? [section.instructions] : [section.description, section.instructions];
  const embed = createEmbed(command ? `📘 Help for /${command.data.name}` : `${section.emoji} ${section.title}`).addFields(fields);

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

  const text = description.filter(Boolean).join("\n\n");
  return text ? embed.setDescription(text) : embed;
}
