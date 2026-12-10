import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder, type ButtonInteraction } from "discord.js";
import type { Command } from "../../discord/command.js";
import { createEmbed, embedMessage } from "../../helpers/create-embed.js";
import type { StreamingConfig } from "./config.js";
import type { StreamPeriod, StreamStore } from "./stream-store.js";

export type StreamingServices = StreamingConfig & { store: StreamStore };

export const streamLeaderboardPrefix = "cino:stream:leaderboard:";
const hostsPerPage = 10;
const periodLabels = { allTime: "All time", weekly: "This week", monthly: "This month" } satisfies Record<StreamPeriod, string>;
type LeaderboardPeriod = StreamPeriod | "default";

function leaderboardPeriod(value: string | null | undefined): LeaderboardPeriod {
  return value === "allTime" || value === "weekly" || value === "monthly" ? value : "default";
}

function formatPoints({ points }: { points: number }) {
  return `\`${points.toLocaleString("en-US")}\` pts`;
}

async function renderLeaderboard({ dayKey, store }: StreamingServices, period: LeaderboardPeriod, requestedPage: number) {
  const rankingPeriod = period === "default" ? "allTime" : period;
  const shownPeriods: StreamPeriod[] = period === "default" ? ["allTime", "monthly"] : ["allTime", "weekly", "monthly"];
  const leaders = await store.leaderboard(dayKey(new Date()), rankingPeriod);
  const pageCount = Math.max(1, Math.ceil(leaders.length / hostsPerPage));
  const page = Math.min(requestedPage, pageCount - 1);
  const offset = page * hostsPerPage;
  const rows = leaders.slice(offset, offset + hostsPerPage).map((member, index) =>
    [
      `**${offset + index + 1}.** <@${member.userId}>`,
      shownPeriods.map((shownPeriod) => `${periodLabels[shownPeriod]} ${formatPoints(member[shownPeriod])}`).join(" | "),
    ].join("\n"),
  );
  const embed = createEmbed(`🏆 Streaming Points Leaderboard · ${periodLabels[rankingPeriod]}`)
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
    /^(?:(default|allTime|weekly|monthly|current|best):)?(\d+)$/.exec(interaction.customId.slice(streamLeaderboardPrefix.length)) ?? [];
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
  await interaction.editReply(await renderLeaderboard(services, leaderboardPeriod(periodValue), page));
}

export const streamCommand: Command<StreamingServices> = {
  data: new SlashCommandBuilder()
    .setName("stream")
    .setDescription("See movie hosting points and the server leaderboard.")
    .addSubcommand((option) => option.setName("profile").setDescription("See a member's streaming points.")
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
      const period = leaderboardPeriod(interaction.options.getString("period"));
      await interaction.editReply(await renderLeaderboard(services, period, 0));
      return;
    }
    const { dayKey, timezone, store } = services;
    const today = dayKey(new Date());
    const targetId = interaction.options.getUser("user")?.id ?? interaction.user.id;
    const ownProfile = targetId === interaction.user.id;
    const { allTime, weekly, monthly } = await store.profile(targetId, today);
    const embed = createEmbed(ownProfile ? `🎥 ${interaction.user.username}'s Streaming Profile` : "🎥 Streaming Profile")
      .addFields(
        { name: periodLabels.allTime, value: formatPoints(allTime), inline: true },
        { name: periodLabels.weekly, value: formatPoints(weekly), inline: true },
        { name: periodLabels.monthly, value: formatPoints(monthly), inline: true },
      )
      .setFooter({ text: `Weeks start on Monday (${timezone}).` });
    if (!ownProfile) embed.setDescription(`<@${targetId}>`);
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
