import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { DiscordAPIError, Events, RESTJSONErrorCodes, type ButtonInteraction, type ChatInputCommandInteraction, type Client } from "discord.js";
import { handleStreamLeaderboardPage, streamCommand, type StreamingServices } from "../src/modules/streaming/stream-command.js";
import type { StreamPeriod, StreamSession, StreamStore } from "../src/modules/streaming/stream-store.js";
import { cappedPoints, firstAwardMs, scoreSession } from "../src/modules/streaming/session-score.js";
import { summarizeStreams } from "../src/modules/streaming/stream-store.js";
import { createStreamUpdates } from "../src/modules/streaming/stream-updates.js";
import { trackStreams } from "../src/modules/streaming/track-streams.js";

const utcDay = (date: Date) => date.toISOString().slice(0, 10);
const minute = 60_000;

test("separate sessions unlock 25 points at 20 minutes and every 15 minutes thereafter", () => {
  const start = Date.UTC(2026, 11, 1, 12);
  const first = scoreSession(start, start + 12 * minute, firstAwardMs, utcDay)[0]!;
  assert.equal(first.points, 0);
  const nextStart = start + 4 * 3_600_000;
  const second = scoreSession(nextStart, nextStart + 8 * minute, first.untilNext, utcDay)[0]!;
  assert.equal(second.points, 25);
  assert.equal(second.untilNext, 15 * minute);
  for (const [minutes, points] of [[19, 0], [20, 25], [34, 25], [35, 50], [50, 75], [60, 75]]) {
    assert.equal(scoreSession(start, start + minutes * minute, firstAwardMs, utcDay)[0]!.points, points);
  }
  assert.equal(cappedPoints(75, 575), 25);
  assert.equal(cappedPoints(25, 600), 0);
});

test("a continuous share carries progress across midnight and credits the milestone day", () => {
  const start = Date.UTC(2026, 11, 6, 23, 40);
  const days = scoreSession(start, start + 35 * minute, firstAwardMs, utcDay);
  assert.deepEqual(days.map(({ day, points, duration }) => [day, points, duration / minute]),
    [["2026-12-06", 0, 20], ["2026-12-07", 50, 15]]);
  const exact = scoreSession(start, start + 20 * minute, firstAwardMs, utcDay);
  assert.deepEqual(exact.map(({ points }) => points), [0, 25]);
});

const unused = async (): Promise<never> => { throw new Error("Unexpected stream session operation"); };
const sessionStubs = { openSessions: async () => [], startSession: unused, pauseSessions: unused,
  resumeSession: unused, reviewSession: unused, closeSession: unused };

test("recovery resumes short known gaps, closes long gaps at cutoff and flags unknown ends", async (t) => {
  const now = Date.UTC(2026, 11, 6, 12);
  t.mock.timers.enable({ apis: ["Date"], now });
  const guild = { id: "guild", available: true, shardId: 0, voiceStates: { cache: new Map() } };
  const channels = new Set(["voice"]);
  const client = Object.assign(new EventEmitter(), { guilds: { cache: new Map([[guild.id, guild]]) } });
  const records: StreamSession[] = [];
  for (const [id, gap] of [["short", 2], ["long", 8], ["unknown", 0], ["left", 2]] as const) {
    records.push({ _id: id, guildId: guild.id, userId: id, voiceId: id, channelId: "voice",
      startedAt: now - 55 * minute, status: "open", pausedAt: gap ? now - gap * minute : undefined });
    if (id !== "left") guild.voiceStates.cache.set(id, { guild, id, sessionId: id, channelId: "voice",
      streaming: true, member: { user: { username: id, bot: false } } });
  }
  const start = t.mock.fn(async (_session: StreamSession) => {});
  const close = t.mock.fn(async (_id: string, _end: number) => 25);
  const resume = t.mock.fn(async (_id: string) => {});
  const review = t.mock.fn(async (_id: string) => {});
  const announcements: string[] = [];
  trackStreams(client as unknown as Client, { guildId: guild.id, channelIds: channels, timezone: "UTC",
    updateChannelId: undefined, dayKey: utcDay }, { openSessions: async () => records, startSession: start,
    closeSession: close, resumeSession: resume, reviewSession: review, pauseSessions: unused } as unknown as StreamStore,
    (message) => announcements.push(message));
  client.emit(Events.ClientReady);
  await setImmediate();
  assert.deepEqual(resume.mock.calls.map(c => c.arguments), [["short"]]);
  assert.deepEqual(review.mock.calls.map(c => c.arguments), [["unknown"]]);
  assert.deepEqual(close.mock.calls.map(c => c.arguments.slice(0, 2)), [["long", now - 8 * minute], ["left", now - 2 * minute]]);
  assert.deepEqual(start.mock.calls.map(c => c.arguments[0].userId), ["long", "unknown"]);
  const live = guild.voiceStates.cache.get("short");
  client.emit(Events.VoiceStateUpdate, live, { ...live, streaming: false });
  client.emit(Events.VoiceStateUpdate, live, { ...live, streaming: false });
  await setImmediate();
  assert.equal(close.mock.callCount(), 3);
  assert.deepEqual(close.mock.calls[2]?.arguments.slice(0, 2), ["short", now]);
  assert.deepEqual(announcements, ["`short` stopped streaming."]);
});

test("weekly, monthly, and lifetime points include legacy and duration rewards", () => {
  assert.deepEqual(summarizeStreams([
    { day: "2026-11-15", streams: ["legacy-1", "legacy-2"] },
    { day: "2026-12-06", durationPoints: 125 },
    { day: "2026-12-07", streams: ["legacy-3"], durationPoints: 300 },
    { day: "2026-12-10", durationPoints: 600 },
  ], "2026-12-10"), {
    allTime: { points: 1325 },
    weekly: { points: 1000 },
    monthly: { points: 1125 },
  });
});

test("the weekly update recaps the completed local week and sends it only once", async (t) => {
  const now = Date.parse("2026-12-13T19:00:00Z"); // Monday in Kolkata, Sunday in UTC.
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now });
  const guild = {
    id: "guild",
    available: true,
    members: {
      fetch: async ({ user }: { user: string }) => {
        if (user === "host1") return { user: { username: "riya" }, nickname: "Movie Host" };
        if (user === "host2") return { user: { username: "sam" }, nickname: "`movie` <@123> @everyone" };
        const code = RESTJSONErrorCodes.UnknownMember;
        throw new DiscordAPIError({ code, message: "Unknown Member" }, code, 404, "GET", "", {});
      },
    },
    client: { users: { fetch: async () => ({ username: "maya" }) } },
  };
  const send = t.mock.fn(async (_message: { content: string; allowedMentions: { parse: string[] } }) => {});
  const channel = {
    guildId: guild.id, send, isSendable: () => true, isTextBased: () => true,
    isVoiceBased: () => false, isDMBased: () => false,
  };
  const config = {
    guildId: guild.id,
    channelIds: new Set<string>(),
    updateChannelId: "stream-updates",
    timezone: "Asia/Kolkata",
    dayKey: (date: Date) => new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(date),
  };
  const client = {
    isReady: () => true,
    channels: { fetch: async () => channel },
    guilds: { cache: new Map([[guild.id, guild]]) },
  } as unknown as Client;
  const claimedWeeks = new Set<string>();
  const leaderboard = t.mock.fn(async (_day: string, _period: StreamPeriod) =>
    [550, 425, 300, 250].map((points, index) => ({
      userId: `host${index + 1}`, allTime: { points }, weekly: { points }, monthly: { points },
    })));
  const store: StreamStore = {
    leaderboard,
    claimWeeklyRecap: async (week) => claimedWeeks.has(week) ? "posted" : "claimed",
    completeWeeklyRecap: async (week) => { claimedWeeks.add(week); },
    profile: async () => { throw new Error("Unexpected profile request"); },
    ...sessionStubs,
  };

  createStreamUpdates(client, config, store);
  t.mock.timers.tick(60_000);
  await setImmediate();
  assert.deepEqual(leaderboard.mock.calls[0]?.arguments, ["2026-12-13", "weekly"]);
  const message = send.mock.calls[0]?.arguments[0];
  assert.equal(message?.content, [
    "**Last week's top streamers**",
    "1. `riya (Movie Host)` · 550 pts",
    "2. `sam (ˋmovieˋ <\u200b@123> @\u200beveryone)` · 425 pts",
    "3. `maya` · 300 pts",
  ].join("\n"));
  assert.deepEqual(message?.allowedMentions, { parse: [] });

  createStreamUpdates(client, config, store);
  t.mock.timers.tick(60_000);
  await setImmediate();
  assert.equal(send.mock.callCount(), 1);
});

test("the default leaderboard shows all-time and monthly points across pages", async (t) => {
  const leaderboard = t.mock.fn(async (_day: string, _period: StreamPeriod) => Array.from({ length: 11 }, (_, index) => ({
    userId: String(index + 1),
    allTime: { points: 200 },
    weekly: { points: 25 },
    monthly: { points: 100 },
  })));
  const services: StreamingServices = {
    guildId: "guild",
    channelIds: new Set(),
    updateChannelId: undefined,
    timezone: "UTC",
    dayKey: () => "2026-12-10",
    store: {
      leaderboard,
      profile: async () => { throw new Error("Unexpected profile request"); },
      ...sessionStubs,
      claimWeeklyRecap: async () => { throw new Error("Unexpected recap claim"); },
      completeWeeklyRecap: async () => { throw new Error("Unexpected recap write"); },
    },
  };
  const editReply = t.mock.fn(async (reply: {
    embeds: { data: { description: string } }[];
    components: { components: { data: { custom_id: string } }[] }[];
  }) => reply);
  const user = { id: "host" };
  async function openLeaderboard(period: StreamPeriod | null) {
    await streamCommand.execute({
      options: { getSubcommand: () => "leaderboard", getString: () => period },
      deferReply: async () => {},
      editReply,
    } as unknown as ChatInputCommandInteraction, services);
  }

  await openLeaderboard(null);
  const [firstPage] = editReply.mock.calls[0]!.arguments;
  assert.match(firstPage.embeds[0]!.data.description, /All time `200` pts \| This month `100` pts/);
  assert.doesNotMatch(firstPage.embeds[0]!.data.description, /This week/);

  await handleStreamLeaderboardPage({
    customId: firstPage.components[0]!.components[1]!.data.custom_id,
    guildId: services.guildId,
    message: { interactionMetadata: { user } },
    user,
    deferUpdate: async () => {},
    editReply,
  } as unknown as ButtonInteraction, services);
  const [secondPage] = editReply.mock.calls[1]!.arguments;
  assert.equal(secondPage.embeds[0]!.data.description, "**11.** <@11>\nAll time `200` pts | This month `100` pts");

  await openLeaderboard("weekly");
  const [weeklyPage] = editReply.mock.calls[2]!.arguments;
  assert.match(weeklyPage.embeds[0]!.data.description, /This week `25` pts/);
  assert.deepEqual(leaderboard.mock.calls.map(({ arguments: [, period] }) => period), ["allTime", "allTime", "weekly"]);
});
