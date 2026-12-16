import { palettes, themeNames, type Theme } from "./palettes.js";
import type { ColorServices } from "./store.js";

export async function seedThemes({ defaults, themes, guildId }: ColorServices, initial = false) {
  if (initial && await themes.findOne({ guildId }, { projection: { _id: 1 } })) return;
  const ids = await defaults.distinct("roleId", { guildId });
  if (ids.length !== Object.keys(palettes).length || ids.some(id => !Object.hasOwn(palettes, id))) {
    if (initial) return;
    throw new Error("The configured guild's snapshot does not match the 22 Film Cord roles. No themes saved.");
  }
  await themes.createIndex({ guildId: 1, key: 1 }, { unique: true });
  for (const key of Object.keys(themeNames) as Theme[]) {
    const colors = Object.fromEntries(Object.entries(palettes).map(([id, gradients]) =>
      [id, gradients[key].map(value => "#" + value.toString(16).padStart(6, "0"))]));
    const result = await themes.updateOne({ guildId, key }, {
      $setOnInsert: { guildId, key, name: themeNames[key], type: "gradient", colors },
    }, { upsert: true });
    console.log(themeNames[key], result.upsertedCount ? "added" : "already exists");
  }
}
