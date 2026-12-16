import {
  ChannelType, GuildVerificationLevel, InteractionContextType, SlashCommandBuilder,
  TimestampStyles, escapeMarkdown, time,
} from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import { currentTheme } from "../../role-colors/command.js";
import type { ColorServices } from "../../role-colors/store.js";

export const serverInfoCommand: Command<{ roleColors?: ColorServices }> = {
  data: new SlashCommandBuilder()
    .setName("serverinfo")
    .setDescription("Show this server’s members, channels, boosts and color theme.")
    .setContexts(InteractionContextType.Guild),
  example: "/serverinfo",
  async execute(interaction, { roleColors }) {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply("Use this command in a server.");
      return;
    }
    await interaction.deferReply();
    const theme = await currentTheme(guild, roleColors).catch(() => {
      console.warn("Could not determine the current role theme for guild", guild.id);
      return "Unavailable";
    });
    const channels = guild.channels.cache.filter(channel => !channel.isThread());
    const count = (...types: ChannelType[]) => channels.filter(channel => types.includes(channel.type)).size;
    const categories = count(ChannelType.GuildCategory);
    const text = count(ChannelType.GuildText, ChannelType.GuildAnnouncement);
    const voice = count(ChannelType.GuildVoice, ChannelType.GuildStageVoice);
    const forums = count(ChannelType.GuildForum, ChannelType.GuildMedia);
    const field = (name: string, value: string | number) => ({
      name, value: typeof value === "number" ? value.toLocaleString("en-US") : value, inline: true,
    });
    const embed = createEmbed(escapeMarkdown(guild.name))
      .setAuthor({ name: "Server information" })
      .addFields(
        field("Owner", `<@${guild.ownerId}>`),
        field("Created", time(guild.createdAt, TimestampStyles.LongDate)),
        field("Color theme", escapeMarkdown(theme)),
        field("Members", guild.memberCount),
        field("Roles", guild.roles.cache.filter(role => role.id !== guild.id).size),
        field("Boosts", `${guild.premiumSubscriptionCount ?? 0} · Level ${guild.premiumTier}`),
        {
          name: `Channels (${channels.size - categories})`,
          value: `${text} text & announcements · ${voice} voice & stages · ${forums} forums & media\n${categories} categories`,
        },
        field("Emojis", guild.emojis.cache.size),
        field("Stickers", guild.stickers.cache.size),
        field("Verification", GuildVerificationLevel[guild.verificationLevel] ?? "Unknown"),
      )
      .setFooter({ text: `Server ID · ${guild.id}` })
      .setTimestamp();
    if (guild.description?.trim()) embed.setDescription(escapeMarkdown(guild.description));
    const icon = guild.iconURL({ size: 256 });
    const banner = guild.bannerURL({ size: 1024 });
    if (icon) embed.setThumbnail(icon);
    if (banner) embed.setImage(banner);
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
