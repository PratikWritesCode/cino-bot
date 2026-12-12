import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, escapeMarkdown, GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel, MessageFlags, PermissionFlagsBits, RESTJSONErrorCodes, SlashCommandBuilder,
  time, TimestampStyles, type AutocompleteInteraction, type ButtonInteraction, type ChatInputCommandInteraction, type Guild,
} from "discord.js";
import type { Command } from "../../discord/command.js";
import { createEmbed } from "../../helpers/create-embed.js";
import type { EntertainmentServices, TitleDiscovery } from "../entertainment/services/title-search.js";
import type { MovieNightConfig } from "./config.js";
import { cancelMovieNightAnnouncement, isDiscordError } from "./lifecycle.js";
import { movieNightAnnouncement, movieNightEventUrl, movieNightFilmEmbed, movieNightFilmLinks, movieNightFilmName, movieNightPrefix } from "./messages.js";
import { movieNightsPerPage, type MovieNight, type MovieNightFilm, type MovieNightStore } from "./store.js";
import { parseMovieNightTime, suggestTimeZones } from "./time.js";

export type MovieNightServices = MovieNightConfig & { store: MovieNightStore } & Pick<EntertainmentServices, "findLetterboxdUrl" | "searchTitle">
  & Pick<TitleDiscovery, "searchMovieSuggestions" | "getTitleDetails">;

const privateReply = { flags: MessageFlags.Ephemeral as const, allowedMentions: { parse: [] } };

function canManage(interaction: Pick<ChatInputCommandInteraction, "member">, roleId: string | undefined) {
  if (!roleId) return false;
  const roles = interaction.member?.roles;
  return Array.isArray(roles) ? roles.includes(roleId) : roles?.cache.has(roleId) === true;
}

function decisionButtons(action: "publish" | "delete", id: string) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`${movieNightPrefix}${action}:${id}`)
      .setLabel(action === "publish" ? "Create & Post" : "Delete Event")
      .setStyle(action === "publish" ? ButtonStyle.Success : ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`${movieNightPrefix}dismiss:${id}`).setLabel("Cancel").setStyle(ButtonStyle.Secondary),
  );
}

export const movieNightCommand: Command<MovieNightServices> = {
  data: new SlashCommandBuilder().setName("movienight").setDescription("Schedule and browse Film Cord movie nights.")
    .addSubcommand((command) => command.setName("schedule").setDescription("Preview and schedule a movie night.")
      .addStringOption((option) => option.setName("movie").setDescription("Search for the movie by title.").setRequired(true).setAutocomplete(true))
      .addStringOption((option) => option.setName("date").setDescription("Date in your selected timezone, DD-MM-YYYY").setRequired(true).setMaxLength(10))
      .addStringOption((option) => option.setName("time").setDescription("24-hour time in your selected timezone, HH:MM").setRequired(true).setMaxLength(5))
      .addStringOption((option) => option.setName("timezone").setDescription("Choose UTC, PST, a GMT offset, or a city timezone.").setRequired(true).setAutocomplete(true))
      .addChannelOption((option) => option.setName("channel").setDescription("Voice channel where the movie will stream.")
        .addChannelTypes(ChannelType.GuildVoice).setRequired(true))
      .addUserOption((option) => option.setName("streamer").setDescription("Who will stream the movie? Defaults to you."))
      .addStringOption((option) => option.setName("second-movie").setDescription("Optional second title for a double feature.").setAutocomplete(true))
      .addStringOption((option) => option.setName("title").setDescription("Optional custom event title.").setMaxLength(100))
      .addStringOption((option) => option.setName("note").setDescription("Optional short note or emojis for the announcement.").setMaxLength(250)))
    .addSubcommand((command) => command.setName("upcoming").setDescription("See the upcoming movie nights.")
      .addIntegerOption((option) => option.setName("page").setDescription("Page number").setMinValue(1).setMaxValue(1000)))
    .addSubcommand((command) => command.setName("past").setDescription("See the movie night history.")
      .addIntegerOption((option) => option.setName("page").setDescription("Page number").setMinValue(1).setMaxValue(1000)))
    .addSubcommand((command) => command.setName("delete").setDescription("Cancel a movie night created by Cino.")
      .addStringOption((option) => option.setName("event").setDescription("Select the event to cancel.").setRequired(true).setAutocomplete(true))),
  example: "/movienight upcoming",
  async execute(interaction, services) {
    const command = interaction.options.getSubcommand();
    if (command === "upcoming" || command === "past") {
      await listEvents(interaction, services, command);
      return;
    }
    if (!canManage(interaction, services.managerRoleId)) {
      const content = services.managerRoleId ? "Only the Events Team can schedule or delete movie nights."
        : "Set up a movie night manager role before scheduling or deleting events.";
      await interaction.reply({ content, ...privateReply });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (command === "delete") {
      const event = await services.store.get(services.guildId, interaction.options.getString("event", true));
      if (!event || !["scheduled", "active"].includes(event.status)) {
        await interaction.editReply("Choose an upcoming movie night created with `/movienight schedule`.");
        return;
      }
      await interaction.editReply({
        content: `Cancel **${escapeMarkdown(event.name)}** on ${time(event.start, TimestampStyles.LongDateTime)}?`,
        components: [decisionButtons("delete", event._id)], allowedMentions: { parse: [] },
      });
      return;
    }
    await previewSchedule(interaction, services);
  },
};

async function listEvents(interaction: ChatInputCommandInteraction, services: MovieNightServices, period: "upcoming" | "past") {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const page = interaction.options.getInteger("page") ?? 1;
  const events = await services.store.list(services.guildId, period, page);
  const rows = events.slice(0, movieNightsPerPage).map((event) => {
    const label = escapeMarkdown(event.name);
    const title = period === "upcoming" && event.discordEventId
      ? `[${label}](${movieNightEventUrl(event.guildId, event.discordEventId)})` : `**${label}**`;
    const status = event.status === "cancelled" ? " · Cancelled" : event.status === "active" ? " · Live" : "";
    return `${title}\n${time(event.start, TimestampStyles.LongDateTime)} · <@${event.hostId}>${status}`;
  });
  const embed = createEmbed(period === "upcoming" ? "Upcoming movie nights" : "Past movie nights")
    .setDescription(rows.join("\n\n") || (page === 1 ? "No movie nights to show." : "No movie nights on this page."));
  if (page > 1 || events.length > movieNightsPerPage) {
    const next = events.length > movieNightsPerPage ? ` · Next: /movienight ${period} page:${page + 1}` : "";
    embed.setFooter({ text: `Page ${page}${next}` });
  }
  await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
}

async function previewSchedule(interaction: ChatInputCommandInteraction, services: MovieNightServices) {
  const { options, user } = interaction;
  const date = options.getString("date", true).trim();
  const localTime = options.getString("time", true).trim();
  const timezone = options.getString("timezone", true).trim();
  const start = parseMovieNightTime(date, localTime, timezone);
  if (!start || start.getTime() <= Date.now()) {
    await interaction.editReply("Choose a valid future date and time in your timezone. Use `DD-MM-YYYY` and `HH:MM`. If clocks change that night, choose a time that occurs once.");
    return;
  }
  const queries = [options.getString("movie", true), options.getString("second-movie")].flatMap((value) => value === null ? [] : [value.trim()]);
  if (queries.some((query) => !query || query.length > 100)) {
    await interaction.editReply("Enter a movie title of up to 100 characters or choose a search suggestion.");
    return;
  }
  const titles = await Promise.all(queries.map((query) => {
    const id = /^tmdb:(\d{1,10})$/.exec(query)?.[1];
    return id ? services.getTitleDetails("movie", Number(id)) : services.searchTitle("movie", query);
  }));
  if (titles.some((title) => title === null)) {
    await interaction.editReply("One of those movies could not be found. Check the title or choose a search suggestion.");
    return;
  }
  if (titles.length === 2 && titles[0]?.id === titles[1]?.id) {
    await interaction.editReply("Choose a different title for the second movie.");
    return;
  }
  const films: MovieNightFilm[] = await Promise.all(titles.flatMap((title) => title ? [title] : []).map(async (title) => ({
    name: title.name, year: title.year, overview: title.overview, posterUrl: title.posterUrl, backdropUrl: title.backdropUrl, imdbId: title.imdbId,
    detailsUrl: title.detailsUrl, runtime: title.details?.runtimeMinutes ?? null, rating: title.rating,
    trailerUrl: title.details?.trailerUrl ?? null,
    letterboxdUrl: await services.findLetterboxdUrl?.("movie", title.id, title.imdbId),
  })));
  const event = await services.store.saveDraft({
    guildId: services.guildId, organizerId: user.id, hostId: options.getUser("streamer")?.id ?? user.id,
    voiceChannelId: options.getChannel("channel", true).id, announcementChannelId: services.channelId,
    name: (options.getString("title")?.trim() || films.map(movieNightFilmName).join(" + ")).slice(0, 100),
    start, timezone, localStart: `${date} ${localTime}`, films, note: options.getString("note")?.trim() || undefined,
  });
  const preview = movieNightAnnouncement(event);
  preview.embeds[0]!.addFields({ name: "Voice channel", value: `<#${event.voiceChannelId}>`, inline: true },
    { name: "Entered time", value: `${event.localStart} (${event.timezone})`, inline: true });
  await interaction.editReply({
    content: `Posting in <#${event.announcementChannelId}>.`,
    embeds: preview.embeds, components: [decisionButtons("publish", event._id)], allowedMentions: { parse: [] },
  });
}

export async function autocompleteMovieNight(interaction: AutocompleteInteraction, services?: MovieNightServices) {
  if (!services || interaction.guildId !== services.guildId || !canManage(interaction, services.managerRoleId)) {
    await interaction.respond([]);
    return;
  }
  const { name, value } = interaction.options.getFocused(true);
  const query = value.trim();
  try {
    if (name === "timezone") {
      await interaction.respond(suggestTimeZones(query));
    } else if (name === "event") {
      const events = await services.store.findUpcoming(services.guildId, query.slice(0, 100));
      await interaction.respond(events.map((event) => ({ name: `${event.name} · ${event.localStart}`.slice(0, 100), value: event._id })));
    } else {
      if (query.length < 2 || query.length > 100) {
        await interaction.respond([]);
        return;
      }
      const titles = await services.searchMovieSuggestions(query).catch((error: unknown) => {
        console.warn("Movie night title suggestions unavailable.", error instanceof Error ? error.message : "");
        return [];
      });
      await interaction.respond(titles.length ? titles.slice(0, 25).map((title) => ({
        name: `${title.name}${title.year ? ` (${title.year})` : ""}`.slice(0, 100), value: `tmdb:${title.id}`,
      })) : [{ name: `Search on submit: ${query}`.slice(0, 100), value: query }]);
    }
  } catch (error) {
    console.warn("Movie night autocomplete failed.", error instanceof Error ? error.message : "");
    if (!interaction.responded) await interaction.respond([]);
  }
}

export async function handleMovieNightButton(interaction: ButtonInteraction, services?: MovieNightServices) {
  const [action, id] = interaction.customId.slice(movieNightPrefix.length).split(":");
  if (!services || !interaction.guild || interaction.guildId !== services.guildId || !id || !/^[0-9a-f]{24}$/.test(id)) {
    await interaction.reply({ content: "This movie night is unavailable.", ...privateReply });
    return;
  }
  const { guild, user } = interaction;
  if (action === "about") {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const event = await services.store.get(guild.id, id);
    await interaction.editReply(event && event.status !== "draft"
      ? { embeds: event.films.map(movieNightFilmEmbed), allowedMentions: { parse: [] } }
      : { content: "Movie details are unavailable." });
    return;
  }
  if (!canManage(interaction, services.managerRoleId)) {
    await interaction.reply({ content: "Only the Events Team can manage movie nights.", ...privateReply });
    return;
  }
  await interaction.deferUpdate();
  if (action === "dismiss") {
    await services.store.deleteDraft(guild.id, id, user.id);
    await interaction.editReply({ content: "Closed.", embeds: [], components: [] });
    return;
  }
  if (action !== "publish" && action !== "delete") return;
  const event = await services.store.claim(guild.id, id, action === "publish" ? "draft" : "upcoming", action === "publish" ? user.id : undefined);
  if (!event) {
    await interaction.followUp({ content: "This movie night is already being handled or is no longer available.", ...privateReply });
    return;
  }
  try {
    const content = action === "publish"
      ? await publishMovieNight(guild, event, services.store)
      : await deleteMovieNight(guild, event, services.store);
    await interaction.editReply({ content, embeds: [], components: [], allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("Could not update a movie night.", error instanceof Error ? error.message : "");
    await interaction.followUp({ content: `Could not ${action === "publish" ? "publish" : "cancel"} the movie night. You can retry from this preview.`, ...privateReply });
  } finally {
    await services.store.release(event);
  }
}

async function publishMovieNight(guild: Guild, event: MovieNight, store: MovieNightStore) {
  const channel = await guild.channels.fetch(event.announcementChannelId);
  if (channel?.type !== ChannelType.GuildText || !guild.members.me
    || !channel.permissionsFor(guild.members.me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    return "Cino needs View Channel, Send Messages, and Embed Links in the schedule channel. No announcement was posted.";
  }
  if (!event.discordEventId) {
    const voice = await guild.channels.fetch(event.voiceChannelId);
    if (voice?.type !== ChannelType.GuildVoice || !voice.permissionsFor(guild.members.me)
      .has([PermissionFlagsBits.CreateEvents, PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])) {
      return "Cino needs Create Events, View Channel, and Connect in the selected voice channel.";
    }
    const description = [
      ...event.films.map((film) => `${escapeMarkdown(movieNightFilmName(film))}\n${movieNightFilmLinks(film).join(" · ") || `[TMDB](${film.detailsUrl})`}`),
      event.note,
    ].filter(Boolean).join("\n\n").slice(0, 1000);
    // If creation was interrupted, Discord may already have accepted the request.
    let created = event.creationStarted ? (await guild.scheduledEvents.fetch()).find((candidate) =>
      candidate.creatorId === guild.members.me?.id && candidate.name === event.name && candidate.channelId === voice.id
      && candidate.scheduledStartTimestamp === event.start.getTime() && candidate.description === description) : undefined;
    if (!created) {
      if (event.start.getTime() <= Date.now()) return "That start time has passed. Create a new preview with a future time.";
      if (!event.creationStarted) await store.beginCreation(event);
      const image = await fetchMovieNightBanner(event.films[0]?.backdropUrl);
      created = await guild.scheduledEvents.create({
        name: event.name, scheduledStartTime: event.start, channel: voice.id, entityType: GuildScheduledEventEntityType.Voice,
        privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly, description,
        ...(image ? { image } : {}), reason: `Movie night requested by ${event.organizerId}`,
      });
    }
    await store.attachEvent(event, created.id);
    event.discordEventId = created.id;
  }
  const message = await channel.send({
    ...movieNightAnnouncement(event), allowedMentions: { parse: [] }, nonce: event._id, enforceNonce: true,
  });
  await store.publish(event, message.id);
  return `Movie night scheduled and posted in <#${event.announcementChannelId}>.`;
}

async function fetchMovieNightBanner(url: string | null | undefined): Promise<Buffer | undefined> {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "image.tmdb.org") return undefined;
    const response = await fetch(parsed, { signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return undefined;
    const maxBytes = 10 * 1024 * 1024;
    const declaredSize = Number(response.headers.get("content-length"));
    if (declaredSize > maxBytes) return undefined;
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.length || data.length > maxBytes) return undefined;
    return data;
  } catch (error) {
    console.warn("Could not load the movie-night banner image.", error instanceof Error ? error.message : "");
    return undefined;
  }
}

async function deleteMovieNight(guild: Guild, event: MovieNight, store: MovieNightStore) {
  if (!event.discordEventId) throw new Error("Movie night is missing its Discord event ID.");
  try {
    await guild.scheduledEvents.delete(event.discordEventId);
  } catch (error) {
    if (!isDiscordError(error, RESTJSONErrorCodes.UnknownGuildScheduledEvent)) throw error;
  }
  await store.setStatus(guild.id, event.discordEventId, "cancelled");
  try {
    await cancelMovieNightAnnouncement(guild, event);
    return "Movie night cancelled.";
  } catch (error) {
    console.error("Could not update the cancelled movie night announcement.", error instanceof Error ? error.message : "");
    return "Movie night cancelled. Cino could not update the announcement in the schedule channel.";
  }
}
