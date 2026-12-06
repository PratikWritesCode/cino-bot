import { EmbedBuilder } from "discord.js";

export function createEmbed(title: string): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x6755d8)
    .setAuthor({ name: "Cino Bot" })
    .setTitle(title);
}

export function embedMessage(title: string, description: string) {
  return { embeds: [createEmbed(title).setDescription(description)] };
}
