import {
  ChannelType, EmbedBuilder, InteractionContextType, MessageFlags, PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import type { Command } from "../../../discord/command.js";

const destinations = [
  ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice,
  ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread,
] as const;

export const messageCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("message")
    .setDescription("Send a message or embed as Cino in a server channel. Administrators only.")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option => option.setName("channel").setDescription("Where to send the message")
      .addChannelTypes(...destinations).setRequired(true))
    .addStringOption(option => option.setName("message").setDescription("Up to 2,000 characters, or 4,096 in an embed. Use \\n for a new line.")
      .setMinLength(1).setMaxLength(4096).setRequired(true))
    .addBooleanOption(option => option.setName("embed").setDescription("Send as an embed instead of plain text"))
    .addStringOption(option => option.setName("title").setDescription("Optional heading when embed is true").setMaxLength(256)),
  example: "/message channel:#announcements message:Movie night starts in 15 minutes!",
  async execute(interaction) {
    if (!interaction.inCachedGuild() || !interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({ content: "Only server administrators can send messages as Cino.", flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const channel = interaction.options.getChannel("channel", true, destinations);
    const message = interaction.options.getString("message", true).replaceAll("\\n", "\n").trim();
    const asEmbed = interaction.options.getBoolean("embed") ?? false;
    const title = interaction.options.getString("title")?.trim();
    if (!message) {
      await interaction.editReply("Enter a message with some visible text.");
      return;
    }
    if (!asEmbed && (title || message.length > 2000)) {
      await interaction.editReply("Set `embed:True` to use a title or send more than 2,000 characters.");
      return;
    }
    if (channel.guildId !== interaction.guildId || !channel.isSendable()) {
      await interaction.editReply("Choose a channel in this server that supports messages.");
      return;
    }
    const permissions = channel.permissionsFor(interaction.client.user);
    const thread = channel.isThread();
    if (!permissions?.has([PermissionFlagsBits.ViewChannel,
      thread ? PermissionFlagsBits.SendMessagesInThreads : PermissionFlagsBits.SendMessages])) {
      await interaction.editReply(`I need View Channel and ${thread ? "Send Messages in Threads" : "Send Messages"} there.`);
      return;
    }
    if (asEmbed && !permissions.has(PermissionFlagsBits.EmbedLinks)) {
      await interaction.editReply("I need Embed Links permission to send an embed there.");
      return;
    }
    const payload = asEmbed
      ? { embeds: [new EmbedBuilder().setColor(0x6755d8).setDescription(message).setTitle(title || null)] }
      : { content: message };
    const post = await channel.send({
      ...payload, allowedMentions: { parse: [] }, nonce: interaction.id, enforceNonce: true,
    });
    await interaction.editReply(`[View posted message](${post.url})`);
  },
};
