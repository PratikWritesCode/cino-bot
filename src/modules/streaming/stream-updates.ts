import { DiscordAPIError, inlineCode, RESTJSONErrorCodes, type Client, type Guild } from "discord.js";
import type { StreamingConfig } from "./config.js";
import { streamPeriodStarts, type StreamStore } from "./stream-store.js";

export function formatStreamName(username: string, nickname?: string | null) {
  const name = nickname ? `${username} (${nickname})` : username;
  // A backtick in a nickname would close the inline code span.
  const text = name.replace(/[\r\n]+/g, " ").replaceAll("`", "ˋ")
    .replace(/<(?=[@#:]|a:)|@(?=everyone|here)/g, "$&\u200b");
  return inlineCode(text);
}

async function fetchStreamName(guild: Guild, userId: string) {
  try {
    const member = await guild.members.fetch({ user: userId, force: true });
    return formatStreamName(member.user.username, member.nickname);
  } catch (error) {
    if (!(error instanceof DiscordAPIError) || error.code !== RESTJSONErrorCodes.UnknownMember) throw error;
  }
  try {
    const user = await guild.client.users.fetch(userId);
    return formatStreamName(user.username);
  } catch (error) {
    if (!(error instanceof DiscordAPIError) || error.code !== RESTJSONErrorCodes.UnknownUser) throw error;
    return inlineCode("Former member");
  }
}

export function createStreamUpdates(client: Client, config: StreamingConfig, store: StreamStore) {
  const { updateChannelId, guildId, dayKey } = config;
  if (!updateChannelId) return undefined;

  const send = async (content: string, nonce?: string) => {
    const channel = await client.channels.fetch(updateChannelId);
    if (!channel?.isSendable() || !channel.isTextBased() || channel.isVoiceBased()
      || channel.isDMBased() || channel.guildId !== guildId) {
      throw new Error("STREAM_UPDATE_CHANNEL_ID must point to a writable text channel in ECONOMY_GUILD_ID.");
    }
    await channel.send({ content, allowedMentions: { parse: [] }, nonce, enforceNonce: nonce !== undefined });
  };

  let completedWeek: string | undefined;
  let checkingRecap = false;
  async function postWeeklyRecap() {
    if (checkingRecap || !client.isReady()) return;
    const guild = client.guilds.cache.get(guildId);
    if (!guild?.available) return;
    const now = new Date();
    const monday = new Date(streamPeriodStarts(dayKey(now)).weekly);
    const sunday = new Date(monday.getTime() - 86_400_000).toISOString().slice(0, 10);
    if (sunday === completedWeek) return;

    checkingRecap = true;
    try {
      const claim = await store.claimWeeklyRecap(sunday, now);
      if (claim === "pending") return;
      if (claim === "claimed") {
        // A stream crossing the weekly boundary can still credit the previous week on close.
        if ((await store.openSessions()).some((stream) => dayKey(new Date(stream.startedAt)) <= sunday)) return;
        const leaders = (await store.leaderboard(sunday, "weekly")).slice(0, 3);
        if (leaders.length) {
          const rows = await Promise.all(leaders.map(async ({ userId, weekly }, index) =>
            `${index + 1}. ${await fetchStreamName(guild, userId)} · ${weekly.points} pts`));
          await send(["**Last week's top streamers**", ...rows].join("\n"), `stream-week-${sunday}`);
        }
        await store.completeWeeklyRecap(sunday);
      }
      completedWeek = sunday;
    } catch (error) {
      console.error("Could not post the weekly stream recap. Will retry.", error instanceof Error ? error.message : "");
    } finally {
      checkingRecap = false;
    }
  }

  setInterval(() => void postWeeklyRecap(), 60_000).unref();

  let announcements = Promise.resolve();
  return (content: string) => {
    announcements = announcements.then(() => send(content)).catch((error: unknown) => {
      console.error("Could not send a stream update.", error instanceof Error ? error.message : "");
    });
  };
}
