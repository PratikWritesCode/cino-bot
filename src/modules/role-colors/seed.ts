import { palettes, themeNames, type Theme } from "./palettes.js";
import type { ColorServices, ColorTheme } from "./store.js";

interface SeedOptions {
  initial?: boolean;
  sync?: boolean;
  key?: Theme;
}

function preset(guildId: string, key: Theme): ColorTheme {
  const sizes = new Set<number>();
  const colors = Object.fromEntries(Object.entries(palettes).map(([id, palette]) => {
    const values = palette[key];
    sizes.add(values.length);
    if (values.some(value => !Number.isInteger(value) || value < 1 || value > 0xffffff)) {
      throw new Error(`Invalid color in ${key} for role ${id}.`);
    }
    return [id, values.map(value => "#" + value.toString(16).padStart(6, "0"))];
  }));
  if (sizes.size !== 1 || (!sizes.has(1) && !sizes.has(2))) {
    throw new Error(`Use one color for every role or two colors for every role in ${key}.`);
  }
  return { guildId, key, name: themeNames[key], type: sizes.has(1) ? "single" : "gradient", colors };
}

export async function seedThemes({ defaults, themes, guildId }: ColorServices, { initial, sync, key }: SeedOptions = {}) {
  if (initial && await themes.findOne({ guildId }, { projection: { _id: 1 } })) return;
  const ids = await defaults.distinct("roleId", { guildId });
  if (ids.length !== Object.keys(palettes).length || ids.some(id => !Object.hasOwn(palettes, id))) {
    if (initial) return;
    throw new Error("The configured guild's snapshot does not match the 22 Film Cord roles. No themes saved.");
  }
  const keys = key ? [key] : Object.keys(themeNames) as Theme[];
  const presets = keys.map(id => preset(guildId, id));
  await themes.createIndex({ guildId: 1, key: 1 }, { unique: true });
  for (const { key, name, type, colors } of presets) {
    const update = sync ? { $set: { type, colors }, $setOnInsert: { name } } : { $setOnInsert: { name, type, colors } };
    const result = await themes.updateOne({ guildId, key }, update, { upsert: true });
    const status = result.upsertedCount ? "added" : result.modifiedCount ? "updated" : sync ? "already current" : "preserved";
    console.log(`${name} ${status} in guild ${guildId} (${ids.length} roles).`);
  }
}
