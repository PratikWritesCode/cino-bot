import { randomUUID } from "node:crypto";
import { Events, type Client, type VoiceState } from "discord.js";
import type { StreamingConfig } from "./config.js";
import type { StreamSession, StreamStore } from "./stream-store.js";
import { formatStreamName } from "./stream-updates.js";

function formatDuration(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!minutes) return "<1 min";
  if (!hours) return `${minutes} min`;
  const hourText = `${hours} ${hours === 1 ? "hr" : "hrs"}`;
  return remainder ? `${hourText} ${remainder} min` : hourText;
}

type SessionStore = Pick<StreamStore, "startSession" | "openSessions" | "pauseSessions" | "resumeSession" | "closeSession" | "reviewSession">;
interface LiveHost { userId: string; channelId: string; voiceId: string | null; name: string }

export function trackStreams(client: Client, config: StreamingConfig, store: SessionStore, announce?: (content: string) => void) {
  const active = new Map<string, StreamSession>();
  const interrupted = new Set<string>();
  let suspended = true;
  let stopping = false;
  let pending = Promise.resolve();

  // Preserve gateway ordering, including when a database write needs a retry.
  function queue(operation: () => Promise<void>) {
    pending = pending.then(async () => {
      for (;;) {
        try {
          await operation();
          return;
        } catch (error) {
          console.error("Could not persist a stream transition. Retrying.", error instanceof Error ? error.name : "");
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }
    });
    return pending;
  }

  function host(state: VoiceState): LiveHost | undefined {
    if (!state.streaming || !state.channelId || !config.channelIds.has(state.channelId) || !state.member || state.member.user.bot) return;
    return { userId: state.id, channelId: state.channelId, voiceId: state.sessionId,
      name: formatStreamName(state.member.user.username, state.member.nickname) };
  }

  function transition(userId: string, live: LiveHost | undefined, now: number, name?: string) {
    const id = randomUUID();
    return async () => {
      const current = active.get(userId);
      if (current && live && current.channelId === live.channelId && current.voiceId === live.voiceId) return;
      if (current) {
        const points = await store.closeSession(current._id, now, config.dayKey);
        active.delete(userId);
        if (name) {
          const duration = now - current.startedAt;
          announce?.(duration > 3_600_000 && points > 0
            ? `${name} ended their stream after \`${formatDuration(duration)}\` and earned \`${points} pts\``
            : `${name} stopped streaming.`);
        }
      }
      if (live) {
        const record: StreamSession = { _id: id, guildId: config.guildId, userId, channelId: live.channelId,
          voiceId: live.voiceId, startedAt: now, status: "open" };
        await store.startSession(record);
        active.set(userId, record);
        if (name) announce?.(`${live.name} is live, click to watch: <#${live.channelId}>`);
      }
    };
  }

  function pause() {
    if (suspended) return pending;
    suspended = true;
    const now = Date.now();
    return queue(async () => { await store.pauseSessions(now); });
  }

  function recover() {
    const guild = client.guilds.cache.get(config.guildId);
    if (!suspended || stopping || !guild?.available) return;
    const now = Date.now();
    const liveHosts = new Map<string, LiveHost>();
    for (const state of guild.voiceStates.cache.values()) {
      const live = host(state);
      if (live) liveHosts.set(live.userId, live);
    }
    const changed = new Set(interrupted);
    interrupted.clear();
    suspended = false;
    const starts = [...liveHosts.values()].map((live) => transition(live.userId, live, now));
    queue(async () => {
      active.clear();
      for (const record of await store.openSessions()) {
        const live = liveHosts.get(record.userId);
        const pauseAt = record.pausedAt;
        if (pauseAt !== undefined && now >= pauseAt && now - pauseAt <= 300_000 && !changed.has(record.userId)
          && live && record.voiceId && live.voiceId === record.voiceId && live.channelId === record.channelId) {
          active.set(record.userId, record);
        } else if (pauseAt !== undefined) {
          await store.closeSession(record._id, pauseAt, config.dayKey);
        } else {
          await store.reviewSession(record._id);
        }
      }
    });
    // Separate operations so retrying one write never reclassifies recovered sessions.
    for (const live of liveHosts.values()) {
      queue(async () => {
        const record = active.get(live.userId);
        if (record) await store.resumeSession(record._id);
      });
    }
    for (const start of starts) queue(start);
  }

  client.on(Events.VoiceStateUpdate, (before, after) => {
    if (after.guild.id !== config.guildId || stopping) return;
    if (before.streaming === after.streaming && before.channelId === after.channelId && before.sessionId === after.sessionId) return;
    if (suspended) { interrupted.add(after.id); return; }
    const member = after.member ?? before.member;
    const name = member && formatStreamName(member.user.username, member.nickname);
    queue(transition(after.id, host(after), Date.now(), name ?? undefined));
  });
  const ourShard = (id: number) => client.guilds.cache.get(config.guildId)?.shardId === id;
  client.on(Events.ShardDisconnect, (_, id) => { if (ourShard(id)) void pause(); });
  client.on(Events.ShardReconnecting, (id) => { if (ourShard(id)) void pause(); });
  client.on(Events.GuildUnavailable, (guild) => { if (guild.id === config.guildId) void pause(); });
  client.on(Events.ShardResume, (id) => { if (ourShard(id)) recover(); });
  client.on(Events.GuildAvailable, (guild) => { if (guild.id === config.guildId) recover(); });
  client.on(Events.ShardReady, (id) => { if (ourShard(id)) recover(); });
  client.on(Events.ClientReady, recover);
  return () => { stopping = true; return pause(); };
}
