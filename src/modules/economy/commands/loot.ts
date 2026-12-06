import { InteractionContextType, SlashCommandBuilder, time, TimestampStyles, type ChatInputCommandInteraction } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { getCollectionProgress, getInventoryValue, searchCooldownSeconds, type InventoryAction, type InventoryError, type InventoryStore } from "../models/inventory.js";
import { casePools, gearCatalog, isCaseId, isGearId, isLootId, lootCatalog, searchPools } from "../models/loot-catalog.js";
import type { EconomyServices } from "../models/wallet.js";

function lootCommand(name: string, description: string) {
  return new SlashCommandBuilder().setName(name).setDescription(description).setContexts(InteractionContextType.Guild);
}

async function apply(interaction: ChatInputCommandInteraction, inventory: InventoryStore, action: InventoryAction) {
  return inventory.apply(interaction.user.id, interaction.id, new Date(interaction.createdTimestamp), action);
}

export function inventoryErrorReply(result: InventoryError) {
  switch (result.status) {
    case "cooldown": return embedMessage("⏳ Search on cooldown", `You can search again ${time(result.nextAt, TimestampStyles.RelativeTime)}.`);
    case "gearRequired": return embedMessage("🏮 Dive Lantern required", "Buy a Dive Lantern in `/shop` to unlock Deep Dive.");
    case "alreadyOwned": return embedMessage("✅ Already owned", "This gear is ready to use.");
    case "notEnoughCoins": return embedMessage("🪙 Insufficient funds", "You need more Cine Coins to buy this gear.");
    case "notEnoughLoot": return embedMessage("📦 Insufficient loot", "You don’t have enough of that item. Check `/inventory`.");
    case "noDuplicates": return embedMessage("📦 No duplicate loot", "Use `/inventory` to see what you own.");
    case "chooseCase": return embedMessage("📦 Choose a case", "You have both types of cases. Use the `case` option in `/open`.");
    case "noCases": return embedMessage("📦 No sealed cases", "Look for one with `/scavenge` or `/dive`.");
    case "expired": return embedMessage("⌛ Interaction expired", "Run the command again.");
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
    await interaction.editReply(inventoryErrorReply(result));
    return;
  }

  const location = action.kind === "open" ? (result.openedCase ? lootCatalog[result.openedCase].name : "Case")
    : searchPools[action.kind === "dive" && action.deep ? "deep" : action.kind].name;
  if (result.jackpot) {
    const jackpot = lootCatalog[result.items[0]!];
    const extras = result.items.slice(1).map((item) => `${lootCatalog[item].emoji} ${lootCatalog[item].name}`).join(", ");
    const embed = createEmbed(`🎉 Jackpot · ${jackpot.name}`)
      .setColor(0xf3b844)
      .setDescription(`${jackpot.emoji} <@${interaction.user.id}> found **${jackpot.name}** in **${location}**.`
        + (extras ? `\nBonus find · ${extras}` : ""))
      .setFooter({ text: `${jackpot.value.toLocaleString("en-US")} Cine Coins in inventory value` });
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    return;
  }

  const finds = result.items.map((item) => {
    const { emoji, name } = lootCatalog[item];
    const hint = isCaseId(item) ? " · Use `/open`" : result.discoveries.includes(item) ? " · ✨ New find" : "";
    return `${emoji} **${name}**${hint}`;
  });
  if (result.coins) finds.push(`🪙 **+${result.coins} Cine Coins**`);
  const icon = action.kind === "open" ? "📦" : action.kind === "dive" ? "🤿" : "🔎";
  await interaction.editReply(embedMessage(`${icon} ${location}`, finds.join("\n") || "Nothing turned up on this search."));
}

const scavengeCommand: Command<EconomyServices> = {
  data: lootCommand("scavenge", `Search the Backlot for props, coins, and rare finds every ${searchCooldownSeconds} seconds.`),
  example: "/scavenge",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    await findLoot(interaction, wallets.inventory, { kind: "scavenge" });
  },
};

const diveCommand: Command<EconomyServices> = {
  data: lootCommand("dive", `Search the Flooded Set for treasure every ${searchCooldownSeconds} seconds.`)
    .addBooleanOption((option) => option.setName("deep").setDescription("Use a Dive Lantern to search the deeper set.")),
  example: "/dive",
  help: {
    instructions: [`Search the Flooded Set every ${searchCooldownSeconds} seconds. Use a Dive Lantern to unlock exclusive Deep Dive finds.`],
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
      await interaction.editReply(embedMessage("📦 Case unavailable", "Use `/inventory` to see your sealed cases."));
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
      .map((id) => `${gearCatalog[id].emoji} **${gearCatalog[id].name}** · ${gear[id]?.toLocaleString("en-US")} coins`);
    const lootRows = Object.keys(loot).filter(isLootId).filter((id) => (loot[id] ?? 0) > 0)
      .map((id) => `${lootCatalog[id].emoji} **${lootCatalog[id].name}** ×${loot[id]?.toLocaleString("en-US")} · ${lootCatalog[id].value.toLocaleString("en-US")} each`);
    const embed = createEmbed("🎒 Inventory")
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
        await interaction.editReply(embedMessage("📦 Item unavailable", "Use `/items` to see what you can sell."));
        return;
      }
      action = { kind: "sell", itemId, quantity: interaction.options.getInteger("quantity") ?? 1 };
    }
    const result = await apply(interaction, wallets.inventory, action);
    if (result.status === "found" || result.status === "bought") throw new Error("Unexpected sale result.");
    if (result.status !== "sold") {
      await interaction.editReply(inventoryErrorReply(result));
      return;
    }
    const label = action.kind === "sell" ? lootCatalog[action.itemId].name : "Spare loot";
    const embed = createEmbed("💰 Loot sold").setColor(0x42bc89).addFields(
      { name: "📦 Sold", value: `${label} ×${result.quantity.toLocaleString("en-US")}`, inline: true },
      { name: "🪙 Proceeds", value: `${result.amount.toLocaleString("en-US")} Cine Coins`, inline: true },
    );
    await interaction.editReply({ embeds: [embed] });
  },
};

const collectionCommand: Command<EconomyServices> = {
  data: lootCommand("collection", "Track your discoveries and unlock profile trophies."),
  example: "/collection",
  async execute(interaction, { wallets }) {
    await interaction.deferReply();
    const progress = getCollectionProgress(await wallets.inventory.get(interaction.user.id));
    const embed = createEmbed("🏆 Loot Collections").addFields(progress.map(({ name, trophy, items, completed, count }) => ({
      name: `${name} · ${count}/${items.length}`,
      value: [
        ...items.map(({ id, discovered }) => `${discovered ? "✅" : "▫️"} ${lootCatalog[id].emoji} ${lootCatalog[id].name}`),
        completed ? `🏆 **${trophy}**` : `Trophy · ${trophy}`,
      ].join("\n"),
      inline: true,
    })));
    await interaction.editReply({ embeds: [embed] });
  },
};

const itemsCommand: Command<EconomyServices> = {
  data: lootCommand("items", "Browse every loot item, its selling price, and reusable gear."),
  example: "/items",
  async execute(interaction) {
    const loot = Object.entries(lootCatalog);
    const saleRow = ([, { emoji, name, value }]: (typeof loot)[number]) =>
      `${emoji} **${name}** · ${value.toLocaleString("en-US")} 🪙`;
    const gearRows = Object.values(gearCatalog).map(({ emoji, name, price }) =>
      `${emoji} **${name}** · ${price.toLocaleString("en-US")} 🪙 to buy`);
    const embed = createEmbed("📒 Item Catalog")
      .setDescription("Prices are in Cine Coins per item. Use `/sell item` to sell loot.")
      .addFields(
        { name: "🎞️ Loot · selling prices", value: loot.filter(([id]) => !isCaseId(id)).map(saleRow).join("\n") },
        { name: "📦 Sealed cases · selling prices", value: loot.filter(([id]) => isCaseId(id)).map(saleRow).join("\n") },
        { name: "🛒 Gear · purchase only", value: gearRows.join("\n") },
      );
    await interaction.reply({ embeds: [embed] });
  },
};

export const lootCommands = [scavengeCommand, diveCommand, openCommand, inventoryCommand, sellCommand, collectionCommand, itemsCommand];
