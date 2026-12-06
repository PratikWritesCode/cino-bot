import { escapeMarkdown, formatEmoji, InteractionContextType, SlashCommandBuilder, time, TimestampStyles } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { findOrRefreshCustomEmoji, type GuildEmojiContext } from "../../../helpers/find-custom-emoji.js";
import { findStudioJob, maxWorkLevel, studioJobs, workLevel, xpForLevel, xpPerLevel, type StudioJob } from "../models/studio-job.js";
import { rewards, type EconomyServices } from "../models/wallet.js";
import { playShiftGame } from "./shift-game.js";

export const economyCurrencyName = "Cine Coins";
const cineCoinEmojiName = "fc_cinecoin";
const cineCoinGuildId = "882468775922917407";
const cineCoinEmojiId = "1578322668275507261";

export async function getEconomyCurrencyEmoji(interaction?: GuildEmojiContext, timeoutMs = 1_000): Promise<string> {
  if (interaction?.guildId === cineCoinGuildId) {
    return formatEmoji({ id: cineCoinEmojiId, name: cineCoinEmojiName });
  }
  return (interaction && await findOrRefreshCustomEmoji(interaction, cineCoinEmojiName, timeoutMs)) ?? "🪙";
}

function formatCoins(amount: number, emoji: string): string {
  return `${emoji} ${amount.toLocaleString("en-US")} ${economyCurrencyName}`;
}

function formatJob({ name, level, pay }: StudioJob, emoji: string): string {
  return `**${name}** · Level ${level} · \`${pay.toLocaleString("en-US")}\` ${emoji}`;
}

export const economyCommand: Command<EconomyServices> = {
  data: new SlashCommandBuilder()
    .setName("economy")
    .setContexts(InteractionContextType.Guild)
    .setDescription(`Earn ${economyCurrencyName}, level up, and unlock higher-paying studio jobs.`)
    .addSubcommand((option) => option.setName("daily")
      .setDescription(`Collect ${rewards.daily.amount.toLocaleString("en-US")} ${economyCurrencyName} every 24 hours.`))
    .addSubcommand((option) => option.setName("shift").setDescription("Play a movie-themed studio challenge for coins and XP once an hour."))
    .addSubcommand((option) => option.setName("profile").setDescription("See studio progression, net worth, and collection trophies.")
      .addUserOption((user) => user.setName("user").setDescription("Whose profile to view. Defaults to you.")))
    .addSubcommand((option) => option.setName("jobs").setDescription("See studio jobs, level requirements, and pay.")
      .addUserOption((user) => user.setName("user").setDescription("Whose job unlocks to view. Defaults to you.")))
    .addSubcommand((option) => option.setName("job").setDescription("Switch to a studio job you have unlocked.")
      .addStringOption((role) => role.setName("role").setDescription("The studio job you want to work.")
        .setRequired(true)
        .addChoices(studioJobs.map(({ id, name, level }) => ({ name: `${name} (Level ${level})`, value: id })))))
    .addSubcommand((option) => option.setName("balance").setDescription(`See a member's ${economyCurrencyName} balance.`)
      .addUserOption((user) => user.setName("user").setDescription("Whose balance to view. Defaults to you.")))
    .addSubcommand((option) => option.setName("leaderboard").setDescription("See the global top ten by wallet balance, net worth, or studio level.")
      .addStringOption((category) => category.setName("category").setDescription("Which leaderboard to view. Defaults to Wallet.")
        .addChoices({ name: "Wallet", value: "wallet" }, { name: "Levels", value: "levels" }, { name: "Net Worth", value: "worth" }))),
  example: "/economy daily",

  async execute(interaction, { wallets }) {
    const action = interaction.options.getSubcommand();
    await interaction.deferReply();
    if (action === "leaderboard") {
      const category = interaction.options.getString("category");
      const levels = category === "levels";
      const worth = category === "worth";
      const coinEmoji = levels ? "" : await getEconomyCurrencyEmoji(interaction, 5_000);
      const leaders = levels
        ? (await wallets.topTenByXp()).map(({ userId, workXp }) => ({
          userId, score: `Level ${workLevel(workXp)} · ${workXp.toLocaleString("en-US")} XP`,
        }))
        : worth ? (await wallets.inventory.topTenByNetWorth()).map(({ userId, netWorth }) => ({
          userId, score: netWorth.toLocaleString("en-US"),
        })) : (await wallets.topTen()).map(({ userId, balance }) => ({
          userId, score: balance.toLocaleString("en-US"),
        }));
      const title = levels ? "Studio Levels" : worth ? "Net Worth" : "Wallet";
      const embed = createEmbed(`🏆 Global ${title} Leaderboard`);
      if (leaders.length) {
        const rows = await Promise.all(leaders.map(async ({ userId, score }, index) => {
          const user = await interaction.client.users.fetch(userId).catch(() => undefined);
          const name = user ? escapeMarkdown(user.username) : `User ${userId}`;
          const rank = ["🥇", "🥈", "🥉"][index] ?? `**${index + 1}.**`;
          return `${rank} ${name} · ${index < 3 ? `**${score}**` : score}`;
        }));
        const topThree = rows.slice(0, 3).join("\n");
        const remaining = rows.slice(3).join("\n");
        const rowsText = remaining ? `${topThree}\n\n${remaining}` : topThree;
        const caption = levels ? "Ranked by total shift XP"
          : worth ? `${coinEmoji} Wallet balance plus inventory value` : `${coinEmoji} Balances in ${economyCurrencyName}`;
        embed.setDescription(`${rowsText}\n\n${caption}`);
      } else {
        embed.setDescription(levels
          ? "No studio XP yet. Earn XP with `/economy shift`."
          : worth ? "Find loot with `/scavenge` or `/dive` to start building your net worth."
            : `The box office is empty. Earn your first ${coinEmoji} ${economyCurrencyName} with \`/economy daily\`.`);
      }
      await interaction.editReply({
        embeds: [embed],
        allowedMentions: { parse: [] },
      });
      return;
    }

    // Discord has acknowledged the command, so allow more time for the first server emoji lookup.
    const coinEmoji = await getEconomyCurrencyEmoji(interaction, 5_000);
    const userId = interaction.user.id;
    if (action === "job") {
      const job = findStudioJob(interaction.options.getString("role", true));
      if (!job) {
        await interaction.editReply(embedMessage("🎬 Job unavailable", "Run `/economy jobs` to see the current jobs."));
        return;
      }
      const selected = await wallets.selectJob(userId, job);
      await interaction.editReply(selected
        ? embedMessage("🎬 Studio job updated", `You’re now working as **${job.name}** for up to **${formatCoins(job.pay, coinEmoji)}** per shift.`)
        : embedMessage("🔒 Studio job locked", `**${job.name}** unlocks at level **${job.level}**. Work shifts to earn XP.`));
      return;
    }

    if (action === "balance" || action === "profile" || action === "jobs") {
      const targetId = interaction.options.getUser("user")?.id ?? userId;
      const ownProfile = targetId === userId;
      const member = `<@${targetId}>`;
      const { balance, job, workXp, inventoryValue, trophies } = await wallets.profile(targetId);
      const level = workLevel(workXp);
      if (action === "balance") {
        const owner = ownProfile ? "Your" : `${member}'s`;
        await interaction.editReply({
          ...embedMessage("💰 Wallet balance", `${owner} wallet holds **${formatCoins(balance, coinEmoji)}**.`),
          allowedMentions: { parse: [] },
        });
      } else if (action === "profile") {
        const xp = workXp % xpPerLevel;
        const barSize = 6;
        const filled = Math.floor(xp * barSize / xpPerLevel);
        const progress = "▰".repeat(filled) + "▱".repeat(barSize - filled);
        const nextJob = studioJobs.find((role) => role.level > level);
        const embed = createEmbed(ownProfile ? `🎬 ${interaction.user.username}'s Studio Profile` : "🎬 Studio Profile")
          .setDescription(ownProfile ? `**${job.name}**` : `${member} · **${job.name}**`)
          .addFields(
            { name: "💰 Balance", value: formatCoins(balance, coinEmoji), inline: true },
            { name: "🎒 Inventory value", value: formatCoins(inventoryValue, coinEmoji), inline: true },
            { name: "💎 Net Worth", value: formatCoins(balance + inventoryValue, coinEmoji), inline: true },
            { name: "⏱️ Full shift pay", value: formatCoins(job.pay, coinEmoji), inline: true },
            { name: `📈 Level ${level}`, value: level === maxWorkLevel ? "Maximum level reached" : `${progress}  ${xp}/${xpPerLevel} XP` },
          );
        if (trophies.length) embed.addFields({ name: "🏆 Collection trophies", value: trophies.join("\n") });
        if (nextJob) {
          embed.setFooter({ text: `Next unlock · ${nextJob.name} at level ${nextJob.level}` });
        }
        await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
      } else {
        const available = studioJobs.filter((role) => role.id !== job.id && role.level <= level);
        const locked = studioJobs.filter((role) => role.level > level);
        const memberLevel = ownProfile ? "Your level" : `${member} · Level`;
        const embed = createEmbed("🎬 Studio Jobs")
          .setDescription(`${memberLevel} \`${level}\` · Full pay per shift`)
          .addFields({ name: "🎬 Current job", value: formatJob(job, coinEmoji) });
        if (available.length) {
          embed.addFields({ name: "🔓 Available jobs", value: available.map((role) => formatJob(role, coinEmoji)).join("\n") });
          if (ownProfile) embed.setFooter({ text: "Use /economy job to switch roles." });
        }
        if (locked.length) {
          embed.addFields({ name: "🔒 Locked jobs", value: locked.map((role) => formatJob(role, coinEmoji)).join("\n") });
        }
        await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
      }
      return;
    }

    if (action === "daily" || action === "shift") {
      const result = await wallets.claim({
        userId,
        kind: action,
        interactionId: interaction.id,
        requestedAt: new Date(interaction.createdTimestamp),
      });
      const ready = time(result.nextAt, TimestampStyles.RelativeTime);
      const label = result.job ? `${result.job.name} shift` : "daily box office payout";
      if (!result.amount) {
        const cooldownLabel = action === "shift" ? "studio shift" : label;
        await interaction.editReply(embedMessage("⏳ Reward on cooldown", `Your next ${cooldownLabel} is available ${ready}.`));
        return;
      }
      if (action === "daily") {
        const embed = createEmbed("🎟️ Daily box office payout").setColor(0x42bc89).addFields(
          { name: "🪙 Earned", value: formatCoins(result.amount, coinEmoji), inline: true },
          { name: "💰 Balance", value: formatCoins(result.balance, coinEmoji), inline: true },
          { name: "⏳ Next claim", value: ready, inline: true },
        );
        await interaction.editReply({ embeds: [embed], components: [] });
        return;
      }

      let game: Awaited<ReturnType<typeof playShiftGame>> | undefined;
      let payout: Awaited<ReturnType<typeof wallets.completeShift>>;
      try {
        game = await playShiftGame(interaction, userId, result.shiftNumber ?? 1);
      } finally {
        payout = await wallets.completeShift(userId, interaction.id, game?.won ?? false);
      }

      const level = workLevel(result.workXp);
      const gainedXp = result.xpEarned > 0 ? `**+${result.xpEarned} XP**\n` : "";
      const progress = level === maxWorkLevel
        ? "Maximum level reached"
        : `${result.workXp - xpForLevel(level)}/${xpPerLevel} XP toward level ${level + 1}`;
      const embed = game.embed.addFields(
        { name: "🪙 Shift pay", value: formatCoins(payout.amount, coinEmoji), inline: true },
        { name: "💰 Balance", value: formatCoins(payout.balance, coinEmoji), inline: true },
        { name: `📈 Level ${level}`, value: `${gainedXp}${progress}`, inline: true },
      );
      const unlocked = studioJobs.find((job) => job.level === level && result.workXp - result.xpEarned < xpForLevel(level));
      if (unlocked) {
        embed.addFields({ name: "Job unlocked", value: `**${unlocked.name}** · Switch with \`/economy job\`.` });
      }
      embed.addFields({ name: "Next shift", value: ready });
      if (result.job) embed.setFooter({ text: result.job.name });
      await interaction.editReply({ embeds: [embed], components: [] });
      return;
    }

    await interaction.editReply(embedMessage("⚠️ Economy command unavailable", "Use `/help command:economy` to see the available commands."));
  },
};
