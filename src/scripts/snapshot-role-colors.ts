import { REST, Routes } from "discord.js";
import { MongoClient } from "mongodb";
import { requireEnv } from "../config/env.js";

interface GuildRoleRecord {
  id: string;
  name: string;
  position: number;
  color: number;
  managed: boolean;
  tags?: { bot_id?: string };
}

interface RoleColorRoleRecord {
  guildId: string;
  roleId: string;
  roleName: string;
  position: number;
  defaultColor: string;
  defaultColorValue: number;
  capturedAt: Date;
}

const guildId = requireEnv("ECONOMY_GUILD_ID");
const rest = new REST({ version: "10" }).setToken(requireEnv("DISCORD_TOKEN"));
const mongo = new MongoClient(requireEnv("MONGODB_URI"), { serverSelectionTimeoutMS: 5_000 });

try {
  const response = await rest.get(Routes.guildRoles(guildId)) as GuildRoleRecord[];
  const roles = [...response].sort((a, b) => a.position - b.position);
  const startIndex = roles.findIndex(({ name }) => name.trim().toLowerCase() === "popcorn club");
  const endIndex = roles.findIndex(({ name }) => name.trim().toLowerCase() === "owner");
  if (startIndex < 0 || endIndex < 0 || startIndex > endIndex) {
    throw new Error("Could not find Popcorn Club followed by Owner in the configured guild's role hierarchy.");
  }

  const range = roles.slice(startIndex, endIndex + 1);
  const isBotRole = (role: GuildRoleRecord) => role.managed || role.tags?.bot_id !== undefined || /\bbots?\b/i.test(role.name);
  const skippedBots = range.filter(isBotRole);
  const selected = range.filter((role) => !isBotRole(role) && role.color !== 0);
  if (!selected.length) throw new Error("No colored, non-bot roles were found in the requested role range.");

  console.log(`Selected ${selected.length} colored roles in guild ${guildId}:`);
  for (const role of selected) {
    console.log(`  ${role.name} | ${role.id} | #${role.color.toString(16).padStart(6, "0")}`);
  }
  console.log(`Skipped ${skippedBots.length} bot role(s) in that range${skippedBots.length ? `: ${skippedBots.map(({ name }) => name).join(", ")}` : "."}`);

  await mongo.connect();
  const collection = mongo.db("film_cord").collection<RoleColorRoleRecord>("role_color_roles");
  await collection.createIndex({ guildId: 1, roleId: 1 }, { unique: true });
  const capturedAt = new Date();
  const result = await collection.bulkWrite(selected.map((role) => {
    const defaultColor = `#${role.color.toString(16).padStart(6, "0")}`;
    return {
      updateOne: {
        filter: { guildId, roleId: role.id },
        update: { $setOnInsert: {
          guildId,
          roleId: role.id,
          roleName: role.name,
          position: role.position,
          defaultColor,
          defaultColorValue: role.color,
          capturedAt,
        } },
        upsert: true,
      },
    };
  }), { ordered: false });

  console.log(`MongoDB snapshot complete: ${result.upsertedCount} added; ${result.matchedCount} already existed and were left unchanged.`);
} finally {
  await mongo.close();
}
