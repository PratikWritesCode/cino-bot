import { optionalEnv, requireEnv } from "../../config/env.js";

export const streamReward = {
  minimumMinutes: 20,
  intervalMinutes: 15,
  intervalPoints: 25,
  dailyPointLimit: 600,
} as const;

export function readStreamingConfig() {
  const channels = optionalEnv("STREAM_CHANNEL_IDS");
  if (!channels) return undefined;

  const channelIds = new Set(channels.split(",").map((id) => id.trim()));
  if ([...channelIds].some((id) => !/^\d{17,20}$/.test(id))) {
    throw new Error("Set STREAM_CHANNEL_IDS to a comma-separated list of Discord channel IDs.");
  }
  const updateChannelId = optionalEnv("STREAM_UPDATE_CHANNEL_ID");
  if (updateChannelId && !/^\d{17,20}$/.test(updateChannelId)) {
    throw new Error("Set STREAM_UPDATE_CHANNEL_ID to a Discord text channel ID.");
  }
  const timezone = optionalEnv("STREAM_TIMEZONE") ?? "UTC";
  const dateFormat = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return {
    guildId: requireEnv("ECONOMY_GUILD_ID"),
    channelIds,
    updateChannelId,
    timezone,
    dayKey: (date: Date) => {
      const parts = Object.fromEntries(dateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
      return `${parts.year}-${parts.month}-${parts.day}`;
    },
  };
}

export type StreamingConfig = NonNullable<ReturnType<typeof readStreamingConfig>>;
