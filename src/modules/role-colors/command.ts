import { GuildFeature, PermissionFlagsBits, SlashCommandBuilder, type Guild, type Role, type RoleColors } from "discord.js";
import type { AutocompleteInteraction } from "discord.js";
import type { Command } from "../../discord/command.js";
import type { ColorServices, ColorTheme } from "./store.js";

export async function autocompleteTheme(interaction: AutocompleteInteraction, services?: ColorServices) {
  if (!services || interaction.guildId !== services.guildId ||
    !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.respond([]);
  }
  const query = interaction.options.getFocused().trim().toLowerCase();
  const choices = [{ name: "Default", value: "default" }];
  try {
    const themes = await services.themes.find({ guildId: services.guildId }, {
      projection: { key: 1, name: 1 }, timeoutMS: 1500,
    }).sort({ name: 1 }).toArray();
    for (const { name, key } of themes) {
      if (typeof name === "string" && name.trim() && name.length <= 100 && typeof key === "string"
        && key !== "default" && /^[a-z0-9_-]{1,100}$/.test(key)) choices.push({ name, value: key });
    }
  } catch {
    console.warn("Could not load role theme suggestions.");
  }
  await interaction.respond(choices.filter(({ name, value }) =>
    name.toLowerCase().includes(query) || value.includes(query)).slice(0, 25));
}

let applying = false;

export const colorThemeCommand: Command<ColorServices | undefined> = {
  data: new SlashCommandBuilder().setName("colortheme")
    .setDescription("Apply a role color theme or restore the saved colors.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option => option.setName("theme").setDescription("Server color theme").setRequired(true)
      .setAutocomplete(true)),
  example: "/colortheme theme:Neon Noir",
  async execute(interaction, services) {
    const guild = interaction.guild;
    const theme = interaction.options.getString("theme", true).trim().toLowerCase();
    if (!services || !guild || guild.id !== services.guildId
      || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply("This theme is unavailable or you lack administrator permission.");
      return;
    }
    if (applying) {
      await interaction.reply("A theme change is already in progress.");
      return;
    }
    applying = true;
    try {
      await interaction.deferReply();
      const result = await applyTheme(guild, services, theme, interaction.user.id);
      await interaction.editReply({ content: result, allowedMentions: { parse: [] } });
    } finally {
      applying = false;
    }
  },
};

function matches(role: Role, colors: RoleColors) {
  return role.colors.primaryColor === colors.primaryColor && role.colors.secondaryColor === colors.secondaryColor
    && role.colors.tertiaryColor === colors.tertiaryColor;
}

function themeColors(theme: ColorTheme, id: string): RoleColors | undefined {
  const values = theme.colors?.[id];
  if (!["gradient", "single"].includes(theme.type) || !Array.isArray(values)
    || values.length !== (theme.type === "gradient" ? 2 : 1)
    || values.some(value => typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value) || value === "#000000")) return;
  return {
    primaryColor: parseInt(values[0]!.slice(1), 16),
    secondaryColor: values[1] ? parseInt(values[1].slice(1), 16) : null,
    tertiaryColor: null,
  };
}

export async function currentTheme(guild: Guild, services?: ColorServices): Promise<string> {
  if (guild.id !== services?.guildId) return "N/A";
  if (applying) return "Updating…";
  const filter = { guildId: guild.id };
  const [roles, records, themes] = await Promise.all([
    guild.roles.fetch(),
    services.defaults.find(filter, { timeoutMS: 3000 }).toArray(),
    services.themes.find(filter, { timeoutMS: 3000 }).toArray(),
  ]);
  if (!records.length) return "Unavailable";
  if (records.every(({ roleId, defaultColorValue }) => {
    const role = roles.get(roleId);
    return role && matches(role, { primaryColor: defaultColorValue, secondaryColor: null, tertiaryColor: null });
  })) return "Default";
  const active = themes.find(theme => typeof theme.name === "string" && theme.name.trim() && theme.name.length <= 100
    && theme.colors && Object.keys(theme.colors).length === records.length && records.every(({ roleId }) => {
      const role = roles.get(roleId);
      const colors = themeColors(theme, roleId);
      return role && colors && matches(role, colors);
    }));
  return active?.name ?? "Custom or mixed";
}

async function applyTheme(guild: Guild, { defaults, themes }: ColorServices, key: string, userId: string) {
  const theme = key === "default" ? null : await themes.findOne({ guildId: guild.id, key });
  if (key !== "default" && (!theme || !["gradient", "single"].includes(theme.type)
    || !theme.colors || typeof theme.name !== "string" || !theme.name.trim() || theme.name.length > 100)) {
    return "Choose a valid theme from the suggestions.";
  }
  if (theme?.type === "gradient" && !guild.features.includes(GuildFeature.EnhancedRoleColors)) {
    return "Enable Enhanced Role Colors in this server before applying a gradient.";
  }
  const [roles, records] = await Promise.all([
    guild.roles.fetch(),
    defaults.find({ guildId: guild.id }).toArray(),
  ]);
  if (!records.length || (theme && Object.keys(theme.colors).length !== records.length)) {
    return "The theme and saved role snapshot do not match. No colors changed.";
  }
  const changes: { role: Role; colors: RoleColors }[] = [];
  const blocked: string[] = [];
  for (const { roleId: id, defaultColorValue: original } of records) {
    const role = roles.get(id);
    if (!original || !Number.isInteger(original) || original < 1 || original > 0xffffff) {
      return `Missing or invalid default color for role ${id}. Check the MongoDB snapshot. No colors changed.`;
    }
    if (!role || role.managed || role.tags?.botId) return `Role ${id} is missing or managed. No colors changed.`;
    const colors = theme ? themeColors(theme, id) : { primaryColor: original, secondaryColor: null, tertiaryColor: null };
    if (!colors) return `Invalid theme colors for ${role.name}. No colors changed.`;
    if (matches(role, colors)) continue;
    if (!role.editable) blocked.push(role.name);
    changes.push({ role, colors });
  }
  if (blocked.length) {
    return `No colors changed. Give Cino Manage Roles and move its role above these roles: ${blocked.join(", ").slice(0, 1700)}`;
  }
  const name = theme?.name ?? "Default";
  let updated = 0;
  for (const { role, colors } of changes) {
    try {
      const result = await role.edit({ colors, reason: `Color theme ${name} requested by ${userId}` });
      if (!matches(result, colors)) throw new Error("Discord returned different colors");
      updated++;
    } catch (error) {
      console.error("Role color update failed", role.id, error instanceof Error ? error.message : "");
      return `Stopped at ${role.name} after ${updated} confirmed changes. Retry the theme to finish or choose Default to restore saved colors.`;
    }
  }
  return `${name} applied. Updated ${updated} roles. ${records.length - updated} already matched.`;
}
