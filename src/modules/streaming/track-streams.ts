import { randomUUID } from "node:crypto";
import { Events, type Client } from "discord.js";
import { streamReward, type StreamingConfig } from "./config.js";
import type { StreamStore } from "./stream-store.js";

interface ActiveStream {
  channelId: string;
  nextReward: { at: number; points: number };
}

export function trackStreams(client: Client, config: StreamingConfig, store: Pick<StreamStore, "recordReward">) {
  const active = new Map<string, ActiveStream>();
  const pending = new Map<string, { userId: string; day: string; points: number }>();
  const minimumMs = streamReward.minimumMinutes * 60_000;
  const intervalMs = streamReward.intervalMinutes * 60_000;
  const minimumPoints = (minimumMs / intervalMs) * streamReward.intervalPoints;
  let saving = false;

  async function saveStreams() {
    if (saving || !pending.size) return;
    saving = true;
    try {
      for (const [id, { userId, day, points }] of pending) {
        try {
          await store.recordReward(userId, day, id, points);
          pending.delete(id);
        } catch (error) {
          console.error("Could not save a streaming reward. Will retry.", error instanceof Error ? error.name : "");
        }
      }
    } finally {
      saving = false;
    }
  }

  function creditStreams(now: number) {
    for (const [userId, { nextReward: reward }] of active) {
      while (reward.at <= now) {
        pending.set(randomUUID(), { userId, day: config.dayKey(new Date(reward.at)), points: reward.points });
        reward.at += intervalMs;
        reward.points = streamReward.intervalPoints;
      }
    }
    void saveStreams();
  }

  client.on(Events.VoiceStateUpdate, (before, after) => {
    const { guild, channelId, id, streaming } = after;
    if (guild.id !== config.guildId || !client.isReady() || !guild.available) return;

    const now = Date.now();
    // Settle time observed up to this update before applying changes to the stream.
    creditStreams(now);
    const stream = active.get(id);
    if (stream && (!streaming || channelId !== stream.channelId)) active.delete(id);

    if (!before.streaming && streaming && channelId && config.channelIds.has(channelId) && after.member?.user.bot === false) {
      active.set(id, { channelId, nextReward: { at: now + minimumMs, points: minimumPoints } });
    }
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
      creditStreams(Date.now());
    } else {
      active.clear();
      void saveStreams();
    }
  }, 5_000).unref();
}
