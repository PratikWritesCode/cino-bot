import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionContextType, MessageFlags, SlashCommandBuilder, type ButtonInteraction,
} from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { gearCatalog, isGearId } from "../models/loot-catalog.js";
import type { EconomyServices } from "../models/wallet.js";
import { inventoryErrorReply } from "./loot.js";

export const shopPurchasePrefix = "cino:economy:purchase:";

const gearIds = Object.keys(gearCatalog).filter(isGearId);

export const shopCommand: Command<EconomyServices> = {
  data: new SlashCommandBuilder().setName("shop").setDescription("Shop for reusable loot gear.")
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) => option.setName("buy").setDescription("Choose gear to buy.")
      .addChoices(...gearIds.map((value) => ({ name: gearCatalog[value].name, value })))),
  example: "/shop",
  help: {
    instructions: ["Browse gear, or choose an item with `buy` and confirm its price."],
    examples: ["/shop buy:Prop Magnet"],
  },
  async execute(interaction, { wallets }) {
    const selected = interaction.options.getString("buy");
    if (selected !== null) {
      if (!isGearId(selected)) {
        await interaction.reply({ ...embedMessage("🛒 Gear unavailable", "Open `/shop` to see what’s available."), flags: MessageFlags.Ephemeral });
        return;
      }
      const { name, price, description, emoji } = gearCatalog[selected];
      const button = new ButtonBuilder().setStyle(ButtonStyle.Success).setLabel("Confirm purchase").setEmoji("✅")
        .setCustomId(`${shopPurchasePrefix}${interaction.user.id}:${selected}:${price}`);
      const embed = createEmbed(`${emoji} Buy ${name}?`)
        .setDescription(description)
        .addFields({ name: "🪙 Price", value: `${price.toLocaleString("en-US")} Cine Coins` });
      await interaction.reply({
        embeds: [embed],
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();
    const { gear } = await wallets.inventory.get(interaction.user.id);
    const embed = createEmbed("🛒 Loot Shop")
      .setDescription("Choose gear with `/shop buy` to purchase it.")
      .addFields(gearIds.map((id) => {
        const { name, price, description, emoji } = gearCatalog[id];
        const label = gear[id] === undefined ? `🪙 ${price.toLocaleString("en-US")} Cine Coins` : "✅ Owned";
        return { name: `${emoji} ${name}`, value: `**${label}**\n${description}`, inline: true };
      }));
    await interaction.editReply({ embeds: [embed] });
  },
};

export async function handleShopPurchase(interaction: ButtonInteraction, economy?: EconomyServices) {
  const [owner, gearId = null, price] = interaction.customId.slice(shopPurchasePrefix.length).split(":");
  if (!interaction.guildId || !economy || !isGearId(gearId) || price !== String(gearCatalog[gearId].price)) {
    await interaction.reply({ ...embedMessage("🛒 Purchase unavailable", "Open `/shop` again."), flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.user.id !== owner) {
    await interaction.reply({ ...embedMessage("🔒 Purchase is private", "Use `/shop` to open your own purchase."), flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferUpdate();
  const result = await economy.wallets.inventory.apply(owner, interaction.id, new Date(interaction.createdTimestamp), { kind: "buy", gearId });
  if (result.status === "found" || result.status === "sold") throw new Error("Unexpected purchase result.");
  const reply = result.status === "bought"
    ? embedMessage("✅ Purchase complete", `${gearCatalog[result.gearId].emoji} **${gearCatalog[result.gearId].name}** is ready to use.\n🪙 Paid **${result.price.toLocaleString("en-US")} Cine Coins**.`)
    : inventoryErrorReply(result);
  await interaction.editReply({ ...reply, content: null, components: [] });
}
