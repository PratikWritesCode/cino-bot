import { DiscordAPIError, Events, GuildScheduledEventStatus, RESTJSONErrorCodes, type Client, type Guild, type GuildScheduledEvent } from "discord.js";
import { movieNightAnnouncement } from "./messages.js";
import type { MovieNight, MovieNightStore } from "./store.js";

export function isDiscordError(error: unknown, code: RESTJSONErrorCodes) {
  return error instanceof DiscordAPIError && error.code === code;
}

export async function cancelMovieNightAnnouncement(guild: Guild, event: MovieNight) {
  if (!event.announcementId) return;
  try {
    const channel = await guild.channels.fetch(event.announcementChannelId);
    if (!channel?.isTextBased()) return;
    await channel.messages.edit(event.announcementId, {
      ...movieNightAnnouncement(event, true), content: null, allowedMentions: { parse: [] },
    });
  } catch (error) {
    if (!isDiscordError(error, RESTJSONErrorCodes.UnknownMessage) && !isDiscordError(error, RESTJSONErrorCodes.UnknownChannel)) throw error;
  }
}

async function syncMovieNight(store: MovieNightStore, event: Pick<GuildScheduledEvent, "id" | "guildId" | "guild">
  & { status: GuildScheduledEventStatus | null }, deleted = false) {
  if (deleted || event.status === GuildScheduledEventStatus.Canceled) {
    const cancelled = await store.setStatus(event.guildId, event.id, "cancelled");
    if (cancelled && event.guild) await cancelMovieNightAnnouncement(event.guild, cancelled);
  } else if (event.status === GuildScheduledEventStatus.Active) {
    await store.setStatus(event.guildId, event.id, "active");
  } else if (event.status === GuildScheduledEventStatus.Completed) {
    await store.setStatus(event.guildId, event.id, "completed");
  }
}

export async function reconcileMovieNights(guild: Guild, store: MovieNightStore) {
  const events = await store.findUnfinished(guild.id);
  for (const event of events) {
    if (!event.discordEventId) continue;
    try {
      const current = await guild.scheduledEvents.fetch({ guildScheduledEvent: event.discordEventId, force: true });
      await syncMovieNight(store, current);
    } catch (error) {
      if (!isDiscordError(error, RESTJSONErrorCodes.UnknownGuildScheduledEvent)) throw error;
      const cancelled = await store.setStatus(guild.id, event.discordEventId, "cancelled");
      if (cancelled) await cancelMovieNightAnnouncement(guild, cancelled);
    }
  }
}

export function trackMovieNightLifecycle(client: Client, guildId: string, store: MovieNightStore) {
  const report = (error: unknown) => console.error("Could not sync a movie night.", error instanceof Error ? error.message : "");
  client.on(Events.GuildScheduledEventUpdate, (_, event) => {
    if (event.guildId === guildId) void syncMovieNight(store, event).catch(report);
  });
  client.on(Events.GuildScheduledEventDelete, (event) => {
    if (event.guildId === guildId) void syncMovieNight(store, event, true).catch(report);
  });
  client.once(Events.ClientReady, () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild?.available) void reconcileMovieNights(guild, store).catch(report);
  });
}
