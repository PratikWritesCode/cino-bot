import { SlashCommandBuilder, time, TimestampStyles } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import type { EconomyServices } from "../models/wallet.js";

export const economyCurrencyName = "Cine Coins";
export const economyCurrencyEmoji = "🪙";

function formatCoins(amount: number): string {
  return `${economyCurrencyEmoji} ${amount.toLocaleString("en-US")} ${economyCurrencyName}`;
}

export const economyCommand: Command<EconomyServices> = {
  data: new SlashCommandBuilder()
    .setName("economy")
    .setDescription(`Earn ${economyCurrencyName}, check your balance, or see the server leaderboard.`)
    .addSubcommand((option) => option.setName("daily").setDescription(`Collect 100 ${economyCurrencyName} every 24 hours.`))
    .addSubcommand((option) => option.setName("shift").setDescription(`Work a studio shift for 25 ${economyCurrencyName} every hour.`))
    .addSubcommand((option) => option.setName("balance").setDescription(`See how many ${economyCurrencyName} you have.`))
    .addSubcommand((option) => option.setName("leaderboard").setDescription("See the ten highest balances in this server.")),
  example: "/economy daily",

  async execute(interaction, { guildId, wallets }) {
    const action = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (action === "leaderboard") {
      const leaders = await wallets.topTen(guildId);
      const rows = leaders.map(({ userId, balance }, index) =>
        `**${index + 1}.** <@${userId}> · ${formatCoins(balance)}`,
      );
      await interaction.editReply({
        embeds: [createEmbed("Box Office Leaderboard").setDescription(
          rows.join("\n") || `The box office is empty. Earn your first ${economyCurrencyName} with \`/economy daily\`.`,
        )],
        allowedMentions: { parse: [] },
      });
      return;
    }

    const userId = interaction.user.id;
    if (action === "balance") {
      const balance = await wallets.balance(guildId, userId);
      await interaction.editReply(`Your wallet holds **${formatCoins(balance)}**.`);
      return;
    }

    if (action === "daily" || action === "shift") {
      const result = await wallets.claim({
        guildId,
        userId,
        kind: action,
        interactionId: interaction.id,
        requestedAt: new Date(interaction.createdTimestamp),
      });
      const ready = time(result.nextAt, TimestampStyles.RelativeTime);
      const label = action === "daily" ? "daily box office payout" : "studio shift";
      const content = result.amount
        ? `Your ${label} earned **${formatCoins(result.amount)}**. Balance **${formatCoins(result.balance)}**. Next available ${ready}.`
        : `Your next ${label} is available ${ready}.`;
      await interaction.editReply(content);
      return;
    }

    await interaction.editReply("That economy command is currently unavailable.");
  },
};
