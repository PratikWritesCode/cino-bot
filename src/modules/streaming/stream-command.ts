import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder, type ButtonInteraction } from "discord.js";
import type { Command } from "../../discord/command.js";
import { createEmbed, embedMessage } from "../../helpers/create-embed.js";
import type { StreamingConfig } from "./config.js";
import type { StreamPeriod, StreamStore } from "./stream-store.js";

export type StreamingServices = StreamingConfig & { store: StreamStore };

export const streamLeaderboardPrefix = "cino:stream:leaderboard:";
const hostsPerPage = 10;
const formatDays = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;
const periodLabels = { allTime: "All time", weekly: "This week", monthly: "This month" } satisfies Record<StreamPeriod, string>;

function streamPeriod(value: string | null | undefined): StreamPeriod {
  return value === "weekly" || value === "monthly" ? value : "allTime";
}

function formatTotals({ streams, points }: { streams: number; points: number }) {
  return `\`${points.toLocaleString("en-US")}\` pts · \`${streams.toLocaleString("en-US")}\` ${streams === 1 ? "stream" : "streams"}`;
}

async function renderLeaderboard({ dayKey, store }: StreamingServices, period: StreamPeriod, requestedPage: number) {
  const leaders = await store.leaderboard(dayKey(new Date()), period);
  const pageCount = Math.max(1, Math.ceil(leaders.length / hostsPerPage));
  const page = Math.min(requestedPage, pageCount - 1);
  const offset = page * hostsPerPage;
  const rows = leaders.slice(offset, offset + hostsPerPage).map((member, index) =>
    [
      `**${offset + index + 1}.** <@${member.userId}>`,
      `All time ${formatTotals(member.allTime)} | Week ${formatTotals(member.weekly)} | Month ${formatTotals(member.monthly)}`,
    ].join("\n"),
  );
  const embed = createEmbed(`🏆 Streaming Points Leaderboard · ${periodLabels[period]}`)
    .setDescription(rows.join("\n\n") || "No streaming points earned in this period.");
  const components = [];
  if (pageCount > 1) {
    embed.setFooter({ text: `Page ${page + 1} of ${pageCount}` });
    components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`${streamLeaderboardPrefix}${period}:${Math.max(0, page - 1)}`)
        .setLabel("Previous")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0),
      new ButtonBuilder()
        .setCustomId(`${streamLeaderboardPrefix}${period}:${page + 1}`)
        .setLabel("Next")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page + 1 === pageCount),
    ));
  }
  return { embeds: [embed], components, allowedMentions: { parse: [] } };
}

export async function handleStreamLeaderboardPage(interaction: ButtonInteraction, services?: StreamingServices) {
  // Older buttons carried either a streak filter or only the page number.
  const [, periodValue, pageId] =
    /^(?:(allTime|weekly|monthly|current|best):)?(\d+)$/.exec(interaction.customId.slice(streamLeaderboardPrefix.length)) ?? [];
  const page = Number(pageId);
  if (!services || services.guildId !== interaction.guildId
    || !Number.isSafeInteger(page)) {
    await interaction.reply({ ...embedMessage("⚠️ Leaderboard page unavailable", "Run `/stream leaderboard` to open the chart again."), flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({
      ...embedMessage("🔒 Leaderboard controls", "Only the person who opened this leaderboard can turn its pages. Run `/stream leaderboard` to browse."),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  await interaction.deferUpdate();
  await interaction.editReply(await renderLeaderboard(services, streamPeriod(periodValue), page));
}

export const streamCommand: Command<StreamingServices> = {
  data: new SlashCommandBuilder()
    .setName("stream")
    .setDescription("See movie hosting points and the server's streaming streaks.")
    .addSubcommand((option) => option.setName("profile").setDescription("See a member's hosting points and streaks.")
      .addUserOption((user) => user.setName("user").setDescription("Whose streaming profile to view. Defaults to you.")))
    .addSubcommand((option) => option.setName("leaderboard").setDescription("Browse the server's streaming points leaderboard.")
      .addStringOption((period) => period.setName("period").setDescription("Which period to rank by. Defaults to all time.")
        .addChoices(
          { name: periodLabels.allTime, value: "allTime" },
          { name: periodLabels.weekly, value: "weekly" },
          { name: periodLabels.monthly, value: "monthly" },
        ))),
  example: "/stream profile",

  async execute(interaction, services) {
    await interaction.deferReply();
    if (interaction.options.getSubcommand() === "leaderboard") {
      const period = streamPeriod(interaction.options.getString("period"));
      await interaction.editReply(await renderLeaderboard(services, period, 0));
      return;
    }
    const { dayKey, timezone, store } = services;
    const today = dayKey(new Date());
    const targetId = interaction.options.getUser("user")?.id ?? interaction.user.id;
    const ownProfile = targetId === interaction.user.id;
    const { allTime, weekly, monthly, currentStreak, bestStreak } = await store.profile(targetId, today);
    const embed = createEmbed(ownProfile ? `🎥 ${interaction.user.username}'s Streaming Profile` : "🎥 Streaming Profile")
      .addFields(
        { name: periodLabels.allTime, value: formatTotals(allTime), inline: true },
        { name: periodLabels.weekly, value: formatTotals(weekly), inline: true },
        { name: periodLabels.monthly, value: formatTotals(monthly), inline: true },
        { name: "🔥 Current streak", value: `\`${formatDays(currentStreak)}\``, inline: true },
        { name: "🏅 Best streak", value: `\`${formatDays(bestStreak)}\``, inline: true },
      )
      .setFooter({ text: `Weeks start on Monday (${timezone}).` });
    if (!ownProfile) embed.setDescription(`<@${targetId}>`);
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
