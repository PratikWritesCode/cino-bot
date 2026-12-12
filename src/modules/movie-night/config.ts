import { optionalEnv, requireEnv } from "../../config/env.js";

export function readMovieNightConfig() {
  const channelId = optionalEnv("MOVIE_NIGHT_CHANNEL_ID");
  const managerRoleId = optionalEnv("MOVIE_NIGHT_MANAGER_ROLE_ID");
  if (!channelId && !managerRoleId) return undefined;
  const isId = (value: string | undefined) => /^\d{17,20}$/.test(value ?? "");
  if (!channelId || !isId(channelId) || (managerRoleId && !isId(managerRoleId))) {
    throw new Error("Set MOVIE_NIGHT_CHANNEL_ID to a Discord channel ID and, if set, MOVIE_NIGHT_MANAGER_ROLE_ID to a Discord role ID.");
  }
  return { guildId: requireEnv("ECONOMY_GUILD_ID"), channelId, managerRoleId };
}

export type MovieNightConfig = NonNullable<ReturnType<typeof readMovieNightConfig>>;
