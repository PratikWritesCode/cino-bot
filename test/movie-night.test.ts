import assert from "node:assert/strict";
import test from "node:test";
import { ChannelType, GuildScheduledEventEntityType, MessageFlags, type AutocompleteInteraction, type ButtonInteraction, type ChatInputCommandInteraction } from "discord.js";
import { autocompleteMovieNight, handleMovieNightButton, movieNightCommand, type MovieNightServices } from "../src/modules/movie-night/command.js";
import { movieNightPrefix } from "../src/modules/movie-night/messages.js";
import type { MovieNight } from "../src/modules/movie-night/store.js";
import { parseMovieNightTime, suggestTimeZones } from "../src/modules/movie-night/time.js";

const eventId = "123456789012345678901234";
const config = { guildId: "100", channelId: "200", managerRoleId: "300" };
const film = {
  id: 42, name: "Example Movie", year: "2026", overview: "A movie synopsis.", rating: null,
  posterUrl: "https://example.com/poster.jpg", imdbId: "tt1234567", detailsUrl: "https://example.com/movie",
};

test("movie autocomplete distinguishes numeric movie titles from TMDB IDs and offers a retry on failure", async (t) => {
  const choices = t.mock.fn(async (_items: { name: string; value: string }[]) => {});
  const lookup = t.mock.fn(async (_query: string) => [{ id: 42, name: "1917", year: "2019", mediaType: "movie" }]);
  const interaction = {
    guildId: config.guildId, member: { roles: [config.managerRoleId] },
    options: { getFocused: () => ({ name: "movie", value: "1917" }) }, respond: choices,
  } as unknown as AutocompleteInteraction;
  await autocompleteMovieNight(interaction, { ...config, searchMovieSuggestions: lookup } as unknown as MovieNightServices);
  assert.deepEqual(choices.mock.calls[0]?.arguments[0], [{ name: "1917 (2019)", value: "tmdb:42" }]);
  t.mock.method(console, "warn", () => {});
  const reset = async () => { throw new Error("ECONNRESET"); };
  await autocompleteMovieNight(interaction, { ...config, searchMovieSuggestions: reset } as unknown as MovieNightServices);
  assert.deepEqual(choices.mock.calls[1]?.arguments[0], [{ name: "Search on submit: 1917", value: "1917" }]);
});

test("movie night times preserve local dates and reject missing or repeated DST times", () => {
  assert.equal(parseMovieNightTime("13-12-2026", "23:30", "GMT+5:30")?.toISOString(), "2026-12-13T18:00:00.000Z");
  assert.equal(parseMovieNightTime("13-07-2026", "23:30", "PST")?.toISOString(), "2026-07-14T07:30:00.000Z");
  assert.equal(parseMovieNightTime("13-07-2026", "23:30", "PDT")?.toISOString(), "2026-07-14T06:30:00.000Z");
  assert.equal(parseMovieNightTime("13-12-2026", "12:00", "GMT+14:15"), undefined);
  assert.equal(suggestTimeZones("UTC+05:30")[0]?.value, "GMT+5:30");
  assert.equal(suggestTimeZones("pst")[0]?.name, "PST (GMT-8)");
  assert.ok(suggestTimeZones("").some(({ value }) => value === "GMT+5:30"));
  assert.equal(parseMovieNightTime("13-12-2026", "23:30", "Asia/Kolkata")?.toISOString(), "2026-12-13T18:00:00.000Z");
  assert.equal(parseMovieNightTime("13-12-2026", "23:30", "America/New_York")?.toISOString(), "2026-12-14T04:30:00.000Z");
  assert.equal(parseMovieNightTime("14-03-2027", "02:30", "America/New_York"), undefined);
  assert.equal(parseMovieNightTime("01-11-2026", "01:30", "America/New_York"), undefined);
  assert.equal(parseMovieNightTime("30-02-2026", "12:00", "UTC"), undefined);
  assert.equal(parseMovieNightTime("2026-12-13", "12:00", "UTC"), undefined);
  assert.equal(parseMovieNightTime("13-12-2026", "12:00", "Invalid/Zone"), undefined);
  assert.deepEqual(suggestTimeZones("new york"), [{ name: "America/New York", value: "America/New_York" }]);
});

test("the organizer previews, publishes and can retry the announcement without duplicating the Discord event", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-11T00:00:00Z") });
  let saved: MovieNight;
  let failAttach = true;
  const store = {
    saveDraft: async (draft: Omit<MovieNight, "_id" | "status">) => (saved = { ...draft, _id: eventId, status: "draft" }),
    claim: async (_guild: string, _id: string, _status: string, organizer: string) =>
      saved.status === "draft" && saved.organizerId === organizer ? { ...saved } : null,
    beginCreation: async () => { saved.creationStarted = true; },
    attachEvent: async (_event: MovieNight, id: string) => {
      if (failAttach) throw new Error("Temporary database failure");
      saved.discordEventId = id;
      delete saved.creationStarted;
    },
    publish: async (_event: MovieNight, id: string) => { saved.announcementId = id; saved.status = "scheduled"; },
    get: async () => saved,
    release: async () => {},
  };
  const services = {
    ...config, store, getTitleDetails: async () => film, findLetterboxdUrl: async () => "https://letterboxd.com/film/example/",
  } as unknown as MovieNightServices;
  const preview = t.mock.fn(async (_message: unknown) => {});
  const defer = t.mock.fn(async (_message: { flags: MessageFlags }) => {});
  const lookup: Record<string, string> = { movie: "tmdb:42", date: "13-12-2026", time: "23:30", timezone: "Asia/Kolkata" };
  await movieNightCommand.execute({
    user: { id: "600" }, member: { roles: [config.managerRoleId] }, deferReply: defer, editReply: preview,
    options: {
      getSubcommand: () => "schedule", getString: (name: string) => lookup[name] ?? null,
      getChannel: () => ({ id: "500" }), getUser: () => ({ id: "700" }),
    },
  } as unknown as ChatInputCommandInteraction, services);
  assert.equal(defer.mock.calls[0]?.arguments[0].flags, MessageFlags.Ephemeral);
  const previewData = preview.mock.calls[0]?.arguments[0] as { embeds: { data: { thumbnail: { url: string } } }[]; content: string };
  assert.equal(previewData.embeds[0]?.data.thumbnail.url, film.posterUrl);
  assert.equal(previewData.content, `Posting in <#${config.channelId}>.`);

  const create = t.mock.fn(async (_options: { name: string; channel: string; entityType: number; scheduledStartTime: Date; description: string }) => ({ id: "800" }));
  let failSend = true;
  const send = t.mock.fn(async (_message: { content?: string; allowedMentions: unknown; nonce: string }) => {
    if (failSend) throw new Error("Temporary send failure");
    return { id: "900" };
  });
  const permissionsFor = () => ({ has: () => true });
  const guild = {
    id: config.guildId, members: { me: { id: "bot" } },
    scheduledEvents: { create, fetch: async () => {
      const created = create.mock.calls[0]?.arguments[0];
      return created ? [{ id: "800", creatorId: "bot", name: created.name, channelId: created.channel,
        scheduledStartTimestamp: created.scheduledStartTime.getTime(), description: created.description }] : [];
    } },
    channels: { fetch: async (id: string) => id === config.channelId
      ? { type: ChannelType.GuildText, permissionsFor, send } : { id, type: ChannelType.GuildVoice, permissionsFor } },
  };
  const followUp = t.mock.fn(async (_message: { content: string }) => {});
  const report = t.mock.method(console, "error", () => {});
  const button = {
    guildId: config.guildId, guild, user: { id: "600" }, member: { roles: [config.managerRoleId] },
    customId: `${movieNightPrefix}publish:${eventId}`, deferUpdate: async () => {}, editReply: preview, followUp,
  };
  await handleMovieNightButton(button as unknown as ButtonInteraction, services);
  assert.match(followUp.mock.calls[0]?.arguments[0].content ?? "", /retry/);
  failAttach = false;
  await handleMovieNightButton(button as unknown as ButtonInteraction, services);
  assert.match(followUp.mock.calls[1]?.arguments[0].content ?? "", /retry/);
  assert.equal(report.mock.callCount(), 2);
  failSend = false;
  await handleMovieNightButton(button as unknown as ButtonInteraction, services);
  assert.equal(create.mock.callCount(), 1);
  const event = create.mock.calls[0]?.arguments[0];
  assert.equal(event?.entityType, GuildScheduledEventEntityType.Voice);
  assert.equal(event?.scheduledStartTime.toISOString(), "2026-12-13T18:00:00.000Z");
  assert.match(event?.description ?? "", /letterboxd\.com/);
  assert.equal(send.mock.calls[1]?.arguments[0].nonce, eventId);
  assert.equal(send.mock.calls[1]?.arguments[0].content, "https://discord.com/events/100/800");
  assert.deepEqual(send.mock.calls[1]?.arguments[0].allowedMentions, { parse: [] });

  const detailsReply = t.mock.fn(async (_message: unknown) => {});
  await handleMovieNightButton({ ...button, user: { id: "member" }, member: { roles: [] },
    customId: `${movieNightPrefix}about:${eventId}`, deferReply: defer, editReply: detailsReply,
  } as unknown as ButtonInteraction, services);
  assert.equal(defer.mock.calls[1]?.arguments[0].flags, MessageFlags.Ephemeral);
  const details = detailsReply.mock.calls[0]?.arguments[0] as { embeds: { data: { description: string } }[] };
  assert.equal(details.embeds[0]?.data.description, film.overview);
});

test("deleting a bot-created movie night keeps its history and marks the announcement cancelled", async (t) => {
  const event = {
    _id: eventId, guildId: config.guildId, status: "scheduled", name: film.name,
    start: new Date("2026-12-13T18:00:00Z"), hostId: "700", films: [film],
    discordEventId: "800", announcementId: "900", announcementChannelId: config.channelId,
  };
  const removeEvent = t.mock.fn(async (_id: string) => {});
  const recordStatus = t.mock.fn(async (_guild: string, _id: string, _status: string) => {});
  const editAnnouncement = t.mock.fn(async (_id: string, _message: { content: string | null; embeds: { data: { title: string } }[] }) => {});
  const services = {
    ...config, store: { claim: async () => event, release: async () => {}, setStatus: recordStatus },
  } as unknown as MovieNightServices;
  await handleMovieNightButton({
    guildId: config.guildId, member: { roles: [config.managerRoleId] }, user: { id: "600" },
    customId: `${movieNightPrefix}delete:${eventId}`, deferUpdate: async () => {}, editReply: async () => {},
    guild: { id: config.guildId, scheduledEvents: { delete: removeEvent }, channels: { fetch: async () => ({
      isTextBased: () => true, messages: { edit: editAnnouncement },
    }) } },
  } as unknown as ButtonInteraction, services);
  assert.deepEqual(removeEvent.mock.calls[0]?.arguments, ["800"]);
  assert.deepEqual(recordStatus.mock.calls[0]?.arguments, [config.guildId, "800", "cancelled"]);
  const [id, message] = editAnnouncement.mock.calls[0]?.arguments ?? [];
  assert.equal(id, "900");
  assert.equal(message?.content, null);
  assert.equal(message?.embeds[0]?.data.title, "Cancelled · Example Movie");
});

test("a member can browse movie nights but cannot open a delete confirmation", async (t) => {
  const list = t.mock.fn(async (_guild: string, _period: string, _page: number) => []);
  const services = { ...config, store: { list } } as unknown as MovieNightServices;
  const reply = t.mock.fn(async (_message: { content: string; flags: MessageFlags }) => {});
  const interaction = { member: { roles: [] }, reply, deferReply: async () => {}, editReply: async () => {} };
  await movieNightCommand.execute({
    ...interaction, options: { getSubcommand: () => "upcoming", getInteger: () => 2 },
  } as unknown as ChatInputCommandInteraction, services);
  assert.deepEqual(list.mock.calls[0]?.arguments, [config.guildId, "upcoming", 2]);
  await movieNightCommand.execute({
    ...interaction, options: { getSubcommand: () => "delete" },
  } as unknown as ChatInputCommandInteraction, services);
  assert.match(reply.mock.calls[0]?.arguments[0].content ?? "", /Only the Events Team/);
  assert.equal(reply.mock.calls[0]?.arguments[0].flags, MessageFlags.Ephemeral);
  await movieNightCommand.execute({
    ...interaction, member: { roles: [config.managerRoleId] }, options: { getSubcommand: () => "schedule" },
  } as unknown as ChatInputCommandInteraction, { ...services, managerRoleId: undefined });
  assert.match(reply.mock.calls[1]?.arguments[0].content ?? "", /Set up a movie night manager role/);
});
