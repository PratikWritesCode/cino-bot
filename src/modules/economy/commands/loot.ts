import { InteractionContextType, SlashCommandBuilder, time, TimestampStyles, type ChatInputCommandInteraction } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import { getCollectionProgress, getInventoryValue, type InventoryAction, type InventoryError, type InventoryStore } from "../models/inventory.js";
import { casePools, gearCatalog, isCaseId, isGearId, isLootId, lootCatalog, searchPools } from "../models/loot-catalog.js";
import type { EconomyServices } from "../models/wallet.js";

function lootCommand(name: string, description: string) {
  return new SlashCommandBuilder().setName(name).setDescription(description).setContexts(InteractionContextType.Guild);
}

async function apply(interaction: ChatInputCommandInteraction, inventory: InventoryStore, action: InventoryAction) {
  return inventory.apply(interaction.user.id, interaction.id, new Date(interaction.createdTimestamp), action);
}

export function inventoryErrorMessage(result: InventoryError): string {
  switch (result.status) {
    case "cooldown": return `Try again ${time(result.nextAt, TimestampStyles.RelativeTime)}.`;
    case "gearRequired": return "Buy a Dive Lantern in `/shop` to unlock Deep Dive.";
    case "alreadyOwned": return "You already own this gear.";
    case "notEnoughCoins": return "You need more Cine Coins to buy this gear.";
    case "notEnoughLoot": return "You don’t have enough of that item. Check `/inventory`.";
    case "noDuplicates": return "You have no duplicates to sell.";
    case "chooseCase": return "You have both types of cases. Choose one with the `case` option in `/open`.";
    case "noCases": return "You don’t have any sealed cases. Look for one with `/scavenge` or `/dive`.";
    case "expired": return "This interaction expired. Run the command again.";
  }
}

async function findLoot(
  interaction: ChatInputCommandInteraction,
  inventory: InventoryStore,
  action: Extract<InventoryAction, { kind: "scavenge" | "dive" | "open" }>,
) {
  const result = await apply(interaction, inventory, action);
  if (result.status !== "found") {
    if (result.status === "bought" || result.status === "sold") throw new Error("Unexpected loot result.");
    await interaction.editReply(inventoryErrorMessage(result));
    return;
  }

  const location = action.kind === "open" ? (result.openedCase ? lootCatalog[result.openedCase].name : "Case")
    : searchPools[action.kind === "dive" && action.deep ? "deep" : action.kind].name;
  if (result.jackpot) {
    const jackpot = result.items[0]!;
    const extras = result.items.slice(1).map((item) => lootCatalog[item].name).join(", ");
    const embed = createEmbed(`🎉 Jackpot · ${lootCatalog[jackpot].name}`)
      .setColor(0xf3b844)
      .setDescription(`<@${interaction.user.id}> found **${lootCatalog[jackpot].name}** in **${location}**.`
        + (extras ? `\nBonus find · ${extras}` : ""))
      .setFooter({ text: `${lootCatalog[jackpot].value.toLocaleString("en-US")} Cine Coins in inventory value` });
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    return;
  }

  const finds = result.items.map((item) => {
    const hint = isCaseId(item) ? " · use `/open`" : result.discoveries.includes(item) ? " · new find" : "";
    return `**${lootCatalog[item].name}**${hint}`;
  });
  if (result.coins) finds.push(`**+${result.coins} Cine Coins**`);
  await interaction.editReply(finds.length ? `**${location}** · ${finds.join(" + ")}` : `**${location}** · Nothing turned up.`);
}

const scavengeCommand: Command<EconomyServices> = {
  data: lootCommand("scavenge", "Search the Backlot for props, coins, and rare finds every 45 seconds."),
  example: "/scavenge",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    await findLoot(interaction, wallets.inventory, { kind: "scavenge" });
  },
};

const diveCommand: Command<EconomyServices> = {
  data: lootCommand("dive", "Search the Flooded Set for treasure every 60 seconds.")
    .addBooleanOption((option) => option.setName("deep").setDescription("Use a Dive Lantern to search the deeper set.")),
  example: "/dive",
  help: {
    instructions: ["Search the Flooded Set every 60 seconds. Use a Dive Lantern to unlock exclusive Deep Dive finds."],
    examples: ["/dive deep:true"],
  },
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    await findLoot(interaction, wallets.inventory, { kind: "dive", deep: interaction.options.getBoolean("deep") ?? false });
  },
};

const openCommand: Command<EconomyServices> = {
  data: lootCommand("open", "Open a sealed case from your inventory.")
    .addStringOption((option) => option.setName("case").setDescription("Choose a case when you own both types.")
      .addChoices(...Object.keys(casePools).filter(isCaseId).map((value) => ({ name: lootCatalog[value].name, value })))),
  example: "/open",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    const selected = interaction.options.getString("case");
    if (selected !== null && !isCaseId(selected)) {
      await interaction.editReply("That case is unavailable.");
      return;
    }
    await findLoot(interaction, wallets.inventory, { kind: "open", caseId: selected ?? undefined });
  },
};

const inventoryCommand: Command<EconomyServices> = {
  data: lootCommand("inventory", "See your gear, loot quantities, and values."),
  example: "/inventory",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    const inventory = await wallets.inventory.get(interaction.user.id);
    const { loot, gear } = inventory;
    const gearRows = Object.keys(gear).filter(isGearId)
      .map((id) => `**${gearCatalog[id].name}** · ${gear[id]?.toLocaleString("en-US")} coins`);
    const lootRows = Object.keys(loot).filter(isLootId).filter((id) => (loot[id] ?? 0) > 0)
      .map((id) => `**${lootCatalog[id].name}** ×${loot[id]?.toLocaleString("en-US")} · ${lootCatalog[id].value.toLocaleString("en-US")} each`);
    const embed = createEmbed("Inventory")
      .setDescription([
        "**Gear**", gearRows.join("\n") || "Buy reusable gear in `/shop`.",
        "", "**Loot**", lootRows.join("\n") || "Find loot with `/scavenge` or `/dive`.",
      ].join("\n"))
      .setFooter({ text: `${getInventoryValue(inventory).toLocaleString("en-US")} Cine Coins in inventory value` });
    await interaction.editReply({ embeds: [embed] });
  },
};

const sellCommand: Command<EconomyServices> = {
  data: lootCommand("sell", "Sell loot for Cine Coins.")
    .addSubcommand((option) => option.setName("item").setDescription("Sell one or more copies of a loot item.")
      .addStringOption((item) => item.setName("item").setDescription("Which item to sell.").setRequired(true)
        .addChoices(...Object.entries(lootCatalog).map(([value, { name }]) => ({ name, value }))))
      .addIntegerOption((quantity) => quantity.setName("quantity").setDescription("How many copies to sell. Defaults to one.")
        .setMinValue(1).setMaxValue(Number.MAX_SAFE_INTEGER)))
    .addSubcommand((option) => option.setName("duplicates").setDescription("Sell all spare copies, keeping one of each item.")),
  example: "/sell duplicates",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    let action: Extract<InventoryAction, { kind: "sell" | "sellDuplicates" }> = { kind: "sellDuplicates" };
    if (interaction.options.getSubcommand() === "item") {
      const itemId = interaction.options.getString("item", true);
      if (!isLootId(itemId)) {
        await interaction.editReply("That item is unavailable.");
        return;
      }
      action = { kind: "sell", itemId, quantity: interaction.options.getInteger("quantity") ?? 1 };
    }
    const result = await apply(interaction, wallets.inventory, action);
    if (result.status === "found" || result.status === "bought") throw new Error("Unexpected sale result.");
    if (result.status !== "sold") {
      await interaction.editReply(inventoryErrorMessage(result));
      return;
    }
    const label = action.kind === "sell" ? lootCatalog[action.itemId].name : "spare loot";
    await interaction.editReply(`Sold **${label} ×${result.quantity.toLocaleString("en-US")}** for **${result.amount.toLocaleString("en-US")} Cine Coins**.`);
  },
};

const collectionCommand: Command<EconomyServices> = {
  data: lootCommand("collection", "Track your discoveries and unlock profile trophies."),
  example: "/collection",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    const progress = getCollectionProgress(await wallets.inventory.get(interaction.user.id));
    const embed = createEmbed("Loot Collections").addFields(progress.map(({ name, trophy, items, completed, count }) => ({
      name: `${name} · ${count}/${items.length}`,
      value: [
        ...items.map(({ id, discovered }) => `${discovered ? "✓" : "○"} ${lootCatalog[id].name}`),
        completed ? `🏆 **${trophy}**` : `Trophy · ${trophy}`,
      ].join("\n"),
      inline: true,
    })));
    await interaction.editReply({ embeds: [embed] });
  },
};

export const lootCommands = [scavengeCommand, diveCommand, openCommand, inventoryCommand, sellCommand, collectionCommand];
