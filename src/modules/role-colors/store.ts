import type { MongoClient } from "mongodb";

interface RoleDefault {
  guildId: string;
  roleId: string;
  defaultColorValue: number;
}

export interface ColorTheme {
  guildId: string;
  key: string;
  name: string;
  type: "gradient" | "single";
  colors: Record<string, string[]>;
}

export function colorStore(client: MongoClient, guildId: string) {
  const db = client.db("film_cord");
  return {
    guildId,
    defaults: db.collection<RoleDefault>("role_color_roles"),
    themes: db.collection<ColorTheme>("role_color_themes"),
  };
}

export type ColorServices = ReturnType<typeof colorStore>;
