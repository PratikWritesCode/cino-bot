import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { DiscordAPIError, Events, RESTJSONErrorCodes, type ButtonInteraction, type ChatInputCommandInteraction, type Client } from "discord.js";
import { handleStreamLeaderboardPage, streamCommand, type StreamingServices } from "../src/modules/streaming/stream-command.js";
import type { StreamPeriod, StreamStore } from "../src/modules/streaming/stream-store.js";
import { summarizeStreams } from "../src/modules/streaming/stream-store.js";
import { createStreamUpdates } from "../src/modules/streaming/stream-updates.js";
import { trackStreams } from "../src/modules/streaming/track-streams.js";

test("continuous solo Go Live time earns points, including after midnight", async (t) => {
  const start = Date.parse("2026-12-09T22:16:00Z");
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: start });

  const channelId = "movie-channel";
  const host = { id: "host", channelId, member: { user: { bot: false, username: "riya" }, nickname: "Movie Host" }, streaming: true };
  const guild = { id: "guild", available: true };
  const client = Object.assign(new EventEmitter(), {
    isReady: () => true,
    guilds: { cache: new Map([[guild.id, guild]]) },
  });
  // Only part of the first award fits under the daily cap. The balance resets at midnight.
  const recordReward = t.mock.fn(async (_userId: string, _day: string, _id: string, points: number) => Math.min(points, 50));
  const announcements: string[] = [];
  trackStreams(client as unknown as Client, {
    guildId: guild.id,
    channelIds: new Set([channelId]),
    updateChannelId: undefined,
    timezone: "UTC",
    dayKey: (date) => date.toISOString().slice(0, 10),
  }, { recordReward }, (content) => announcements.push(content));

  function changeVoice(before: typeof host, after: typeof host) {
    client.emit(Events.VoiceStateUpdate, before, { ...after, guild });
  }

  async function advanceMinutes(minutes: number) {
    t.mock.timers.setTime(start + minutes * 60_000);
    t.mock.timers.tick(5_000);
    await setImmediate();
  }

  const stopped = { ...host, streaming: false };
  changeVoice(stopped, host);
  await advanceMinutes(29);
  changeVoice(host, stopped);
  changeVoice(stopped, host);
  await advanceMinutes(88);
  assert.equal(recordReward.mock.callCount(), 0);

  await advanceMinutes(129);
  const rewards = recordReward.mock.calls.map(({ arguments: [userId, day, , points] }) => [userId, day, points]);
  assert.deepEqual(rewards, [
    [host.id, "2026-12-09", 100],
    [host.id, "2026-12-10", 25],
    [host.id, "2026-12-10", 25],
  ]);
  changeVoice(host, stopped);
  await advanceMinutes(189);
  assert.equal(recordReward.mock.callCount(), 3);
  assert.equal(announcements.length, 5);
  assert.match(announcements[0]!, /riya \(Movie Host\) is live in <#movie-channel>/);
  assert.match(announcements[1]!, /earned \*\*0 stream points/);
  assert.match(announcements[2]!, /is live in <#movie-channel>/);
  assert.match(announcements[3]!, /riya \(Movie Host\) earned \*\*50 stream points.*still live/);
  assert.match(announcements[4]!, /riya \(Movie Host\) wrapped up .*earned \*\*100 stream points/);
});

test("the end recap waits for a reward earned as the stream stops", async (t) => {
  const start = Date.parse("2026-12-09T20:00:00Z");
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: start });
  const guild = { id: "guild", available: true };
  const host = { id: "host", guild, channelId: "movie-channel", member: { user: { bot: false, username: "sam" }, nickname: null }, streaming: true };
  const stopped = { ...host, streaming: false };
  const client = Object.assign(new EventEmitter(), { isReady: () => true });
  const announcements: string[] = [];
  const credit = Promise.withResolvers<number>();
  trackStreams(client as unknown as Client, {
    guildId: guild.id,
    channelIds: new Set([host.channelId]),
    updateChannelId: undefined,
    timezone: "UTC",
    dayKey: (date) => date.toISOString().slice(0, 10),
  }, { recordReward: () => credit.promise }, (content) => announcements.push(content));

  client.emit(Events.VoiceStateUpdate, stopped, host);
  t.mock.timers.setTime(start + 60 * 60_000);
  client.emit(Events.VoiceStateUpdate, host, stopped);
  assert.equal(announcements.length, 1);
  credit.resolve(25);
  await setImmediate();
  assert.equal(announcements.length, 3);
  assert.match(announcements[1]!, /^🎬 sam earned \*\*25 stream points/);
  assert.doesNotMatch(announcements[1]!, /still live/);
  assert.match(announcements[2]!, /^🍿.*25 stream points/);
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
        if (user === "host2") return { user: { username: "sam" }, nickname: "*movie* <@123> @everyone" };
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
    recordReward: async () => { throw new Error("Unexpected reward write"); },
  };

  createStreamUpdates(client, config, store);
  t.mock.timers.tick(60_000);
  await setImmediate();
  assert.deepEqual(leaderboard.mock.calls[0]?.arguments, ["2026-12-13", "weekly"]);
  const message = send.mock.calls[0]?.arguments[0];
  assert.match(message?.content ?? "", /1\. riya \(Movie Host\) · \*\*550\*\* points/);
  assert.ok(message?.content.includes("2. sam (\\*movie\\* <\u200b@123> @\u200beveryone)"));
  assert.match(message?.content ?? "", /3\. maya · \*\*300\*\* points/);
  assert.doesNotMatch(message?.content ?? "", /<@|@everyone/);
  assert.doesNotMatch(message?.content ?? "", /host4/);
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
      recordReward: async () => { throw new Error("Unexpected reward write"); },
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
