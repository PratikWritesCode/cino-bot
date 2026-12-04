import { randomUUID } from "node:crypto";
import { Events, type Client, type Guild } from "discord.js";
import { streamReward, type StreamingConfig } from "./config.js";
import type { StreamStore } from "./stream-store.js";

interface ActiveStream {
  channelId: string;
  eligibleSince?: number;
  qualified: boolean;
}

export function trackStreams(client: Client, config: StreamingConfig, store: Pick<StreamStore, "recordStream">) {
  const active = new Map<string, ActiveStream>();
  const pending = new Map<string, { userId: string; day: string }>();
  const minimumMs = streamReward.minutes * 60_000;
  let saving = false;

  async function saveStreams() {
    if (saving || !pending.size) return;
    saving = true;
    try {
      for (const [id, { userId, day }] of pending) {
        try {
          await store.recordStream(userId, day, id);
          pending.delete(id);
        } catch (error) {
          console.error("Could not save a qualifying stream. Will retry.", error instanceof Error ? error.name : "");
        }
      }
    } finally {
      saving = false;
    }
  }

  function qualifyStreams(now: number) {
    for (const [userId, stream] of active) {
      if (stream.qualified || stream.eligibleSince === undefined) continue;
      const qualifiedAt = stream.eligibleSince + minimumMs;
      if (qualifiedAt > now) continue;

      stream.qualified = true;
      pending.set(randomUUID(), { userId, day: config.dayKey(new Date(qualifiedAt)) });
    }
    void saveStreams();
  }

  function refreshEligibility(guild: Guild, now: number) {
    const humanCounts = new Map<string, number>();
    for (const state of guild.voiceStates.cache.values()) {
      if (state.channelId && config.channelIds.has(state.channelId) && state.member?.user.bot === false) {
        humanCounts.set(state.channelId, (humanCounts.get(state.channelId) ?? 0) + 1);
      }
    }
    for (const [userId, stream] of active) {
      const state = guild.voiceStates.cache.get(userId);
      if (!state?.streaming || state.channelId !== stream.channelId) {
        active.delete(userId);
      } else if ((humanCounts.get(stream.channelId) ?? 0) < 2) {
        stream.eligibleSince = undefined;
      } else {
        stream.eligibleSince ??= now;
      }
    }
  }

  client.on(Events.VoiceStateUpdate, (before, after) => {
    const { guild, channelId } = after;
    if (guild.id !== config.guildId || !client.isReady() || !guild.available) return;

    const now = Date.now();
    // Settle time observed up to this update before applying the join, leave, or stop.
    qualifyStreams(now);
    if (!before.streaming && after.streaming && channelId && config.channelIds.has(channelId) && after.member?.user.bot === false) {
      active.set(after.id, { channelId, qualified: false });
    }
    refreshEligibility(guild, now);
  });

  client.on(Events.ShardDisconnect, (_, shardId) => {
    if (client.guilds.cache.get(config.guildId)?.shardId === shardId) active.clear();
  });
  client.on(Events.GuildUnavailable, (guild) => {
    if (guild.id === config.guildId) active.clear();
  });
  setInterval(() => {
    const guild = client.guilds.cache.get(config.guildId);
    if (client.isReady() && guild?.available) {
      qualifyStreams(Date.now());
    } else {
      active.clear();
      void saveStreams();
    }
  }, 5_000).unref();
}
