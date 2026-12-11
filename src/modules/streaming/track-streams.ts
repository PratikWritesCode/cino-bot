import { randomUUID } from "node:crypto";
import { Events, type Client } from "discord.js";
import { streamReward, type StreamingConfig } from "./config.js";
import type { StreamStore } from "./stream-store.js";
import { formatStreamName } from "./stream-updates.js";

interface ActiveStream {
  userId: string;
  name: string;
  channelId: string;
  startedAt: number;
  endedAt?: number;
  creditedPoints: number;
  pendingRewards: number;
  nextReward: { at: number; points: number };
}

function formatDuration(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!minutes) return "less than a minute";
  if (!hours) return `${minutes} min`;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

export function trackStreams(
  client: Client,
  config: StreamingConfig,
  store: Pick<StreamStore, "recordReward">,
  announce?: (content: string) => void,
) {
  const active = new Map<string, ActiveStream>();
  const pending = new Map<string, { stream: ActiveStream; at: number; points: number }>();
  const minimumMs = streamReward.minimumMinutes * 60_000;
  const intervalMs = streamReward.intervalMinutes * 60_000;
  const minimumPoints = (minimumMs / intervalMs) * streamReward.intervalPoints;
  let saving = false;

  function announceRecap(stream: ActiveStream) {
    if (stream.endedAt === undefined || stream.pendingRewards) return;
    const duration = formatDuration(stream.endedAt - stream.startedAt);
    announce?.(`🍿 ${stream.name} wrapped up in <#${stream.channelId}> after **${duration}** and earned **${stream.creditedPoints} stream points**.`);
  }

  async function saveStreams() {
    if (saving || !pending.size) return;
    saving = true;
    try {
      const retrying = new Set<string>();
      for (const [id, { stream, at, points }] of pending) {
        if (retrying.has(stream.userId)) continue;
        let credited: number;
        try {
          credited = await store.recordReward(stream.userId, config.dayKey(new Date(at)), id, points);
        } catch (error) {
          retrying.add(stream.userId);
          console.error("Could not save a streaming reward. Will retry.", error instanceof Error ? error.name : "");
          continue;
        }
        pending.delete(id);
        stream.pendingRewards--;
        if (credited > 0 && !stream.creditedPoints) {
          const duration = formatDuration(at - stream.startedAt);
          const live = active.get(stream.userId) === stream ? " The stream is still live!" : "";
          announce?.(`🎬 ${stream.name} earned **${credited} stream points** after **${duration}** in <#${stream.channelId}>.${live}`);
        }
        stream.creditedPoints += credited;
        announceRecap(stream);
      }
    } finally {
      saving = false;
    }
  }

  function creditStreams(now: number) {
    for (const stream of active.values()) {
      const reward = stream.nextReward;
      while (reward.at <= now) {
        pending.set(randomUUID(), { stream, at: reward.at, points: reward.points });
        stream.pendingRewards++;
        reward.at += intervalMs;
        reward.points = streamReward.intervalPoints;
      }
    }
    void saveStreams();
  }

  client.on(Events.VoiceStateUpdate, (before, after) => {
    const { guild, channelId, id, member, streaming } = after;
    if (guild.id !== config.guildId || !client.isReady() || !guild.available) return;

    const now = Date.now();
    // Settle time observed up to this update before applying changes to the stream.
    creditStreams(now);
    const stream = active.get(id);
    if (stream && (!streaming || channelId !== stream.channelId)) {
      active.delete(id);
      stream.endedAt = now;
      announceRecap(stream);
    }

    if (!before.streaming && streaming && channelId && config.channelIds.has(channelId) && member?.user.bot === false) {
      const name = formatStreamName(member.user.username, member.nickname);
      active.set(id, {
        userId: id,
        name,
        channelId,
        startedAt: now,
        creditedPoints: 0,
        pendingRewards: 0,
        nextReward: { at: now + minimumMs, points: minimumPoints },
      });
      announce?.(`🔴 ${name} is live in <#${channelId}>. Join the voice channel to watch!`);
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
