import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { Events, type Client } from "discord.js";
import { summarizeStreams } from "../src/modules/streaming/stream-store.js";
import { trackStreams } from "../src/modules/streaming/track-streams.js";

test("only continuous Go Live time with an audience earns points, including after midnight", async (t) => {
  const start = Date.parse("2026-12-09T21:20:00Z");
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: start });

  const channelId = "movie-channel";
  const audience = { id: "viewer", channelId, member: { user: { bot: false } }, streaming: false };
  const host = { ...audience, id: "host", streaming: true };
  const states = new Map([[audience.id, audience], [host.id, host]]);
  const guild = { id: "guild", available: true, voiceStates: { cache: states } };
  const client = Object.assign(new EventEmitter(), {
    isReady: () => true,
    guilds: { cache: new Map([[guild.id, guild]]) },
  });
  const recordReward = t.mock.fn(async (_userId: string, _day: string, _id: string, _points: number) => {});
  trackStreams(client as unknown as Client, {
    guildId: guild.id,
    channelIds: new Set([channelId]),
    timezone: "UTC",
    dayKey: (date) => date.toISOString().slice(0, 10),
  }, { recordReward });

  function changeVoice(before: typeof host, after: typeof host) {
    states.set(after.id, after);
    client.emit(Events.VoiceStateUpdate, before, { ...after, guild });
  }

  async function advanceMinutes(minutes: number) {
    t.mock.timers.setTime(start + minutes * 60_000);
    t.mock.timers.tick(5_000);
    await setImmediate();
  }

  const stopped = { ...host, streaming: false };
  const botViewer = { ...audience, member: { user: { bot: true } } };
  changeVoice(stopped, host);
  await advanceMinutes(29);
  changeVoice(audience, botViewer);
  await advanceMinutes(40);
  changeVoice(botViewer, audience);
  await advanceMinutes(85);
  changeVoice(host, stopped);
  changeVoice(stopped, host);
  await advanceMinutes(144);
  assert.equal(recordReward.mock.callCount(), 0);

  await advanceMinutes(185);
  const rewards = recordReward.mock.calls.map(({ arguments: [userId, day, , points] }) => [userId, day, points]);
  assert.deepEqual(rewards, [
    [host.id, "2026-12-09", 100],
    [host.id, "2026-12-10", 25],
    [host.id, "2026-12-10", 25],
  ]);
  changeVoice(host, stopped);
  await advanceMinutes(245);
  assert.equal(recordReward.mock.callCount(), 3);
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
