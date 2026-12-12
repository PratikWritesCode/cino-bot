import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, time, TimestampStyles } from "discord.js";
import { createEmbed } from "../../helpers/create-embed.js";
import type { MovieNight, MovieNightFilm } from "./store.js";

export const movieNightPrefix = "cino:movienight:";

export function movieNightEventUrl(guildId: string, eventId: string) {
  return `https://discord.com/events/${guildId}/${eventId}`;
}

export function movieNightFilmName(film: MovieNightFilm) {
  return film.year ? `${film.name} (${film.year})` : film.name;
}

export function movieNightFilmLinks(film: MovieNightFilm) {
  return [
    film.imdbId ? ["IMDb", `https://www.imdb.com/title/${film.imdbId}/`] : undefined,
    film.letterboxdUrl ? ["Letterboxd", film.letterboxdUrl] : undefined,
  ].flatMap((link) => link ? [`[${link[0]}](${link[1]})`] : []);
}

export function movieNightAnnouncement(event: MovieNight, cancelled = false) {
  const description = [
    time(event.start, TimestampStyles.LongDateTime),
    `Streaming: <@${event.hostId}>`,
    event.note,
  ].filter(Boolean).join("\n");
  const embed = createEmbed(cancelled ? `Cancelled · ${event.name}` : event.name).setDescription(description);
  const poster = event.films[0]?.posterUrl;
  if (poster) embed.setThumbnail(poster);

  const buttons = [new ButtonBuilder().setCustomId(`${movieNightPrefix}about:${event._id}`)
    .setLabel(event.films.length > 1 ? "About the Movies" : "About the Movie").setStyle(ButtonStyle.Secondary)];
  if (event.discordEventId && !cancelled) {
    buttons.unshift(new ButtonBuilder().setURL(movieNightEventUrl(event.guildId, event.discordEventId))
      .setLabel("View Event").setStyle(ButtonStyle.Link));
  }
  return { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] };
}

export function movieNightFilmEmbed(film: MovieNightFilm) {
  const links = movieNightFilmLinks(film);
  const embed = createEmbed(escapeMarkdown(movieNightFilmName(film)).slice(0, 256))
    .setDescription(escapeMarkdown(film.overview.trim()).slice(0, 1500) || "No synopsis available.");
  if (film.runtime) embed.addFields({ name: "Runtime", value: `${film.runtime} min`, inline: true });
  if (links.length) embed.addFields({ name: "Links", value: links.join(" · "), inline: true });
  if (film.posterUrl) embed.setThumbnail(film.posterUrl);
  return embed;
}
