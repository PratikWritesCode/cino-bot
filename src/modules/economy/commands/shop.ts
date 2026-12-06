import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionContextType, MessageFlags, SlashCommandBuilder, type ButtonInteraction,
} from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import { gearCatalog, isGearId } from "../models/loot-catalog.js";
import type { EconomyServices } from "../models/wallet.js";
import { inventoryErrorMessage } from "./loot.js";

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
        await interaction.reply({ content: "That gear is unavailable.", flags: MessageFlags.Ephemeral });
        return;
      }
      const { name, price, description } = gearCatalog[selected];
      const button = new ButtonBuilder().setStyle(ButtonStyle.Success).setLabel("Confirm purchase")
        .setCustomId(`${shopPurchasePrefix}${interaction.user.id}:${selected}:${price}`);
      await interaction.reply({
        content: `Buy **${name}** for **${price.toLocaleString("en-US")} Cine Coins**?\n${description}`,
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();
    const { gear } = await wallets.inventory.get(interaction.user.id);
    const embed = createEmbed("Loot Shop")
      .setDescription("Choose gear with `/shop buy` to purchase it.")
      .addFields(gearIds.map((id) => {
        const { name, price, description } = gearCatalog[id];
        const label = gear[id] === undefined ? `${price.toLocaleString("en-US")} Cine Coins` : "Owned";
        return { name: `${name} · ${label}`, value: description };
      }));
    await interaction.editReply({ embeds: [embed] });
  },
};

export async function handleShopPurchase(interaction: ButtonInteraction, economy?: EconomyServices) {
  const [owner, gearId = null, price] = interaction.customId.slice(shopPurchasePrefix.length).split(":");
  if (!interaction.guildId || !economy || !isGearId(gearId) || price !== String(gearCatalog[gearId].price)) {
    await interaction.reply({ content: "This purchase is unavailable. Open `/shop` again.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.user.id !== owner) {
    await interaction.reply({ content: "Use `/shop` to open your own purchase.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferUpdate();
  const result = await economy.wallets.inventory.apply(owner, interaction.id, new Date(interaction.createdTimestamp), { kind: "buy", gearId });
  if (result.status === "found" || result.status === "sold") throw new Error("Unexpected purchase result.");
  const content = result.status === "bought"
    ? `Bought **${gearCatalog[result.gearId].name}** for **${result.price.toLocaleString("en-US")} Cine Coins**. It’s ready to use.`
    : inventoryErrorMessage(result);
  await interaction.editReply({ content, components: [] });
}
