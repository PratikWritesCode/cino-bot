import { escapeMarkdown, time, TimestampStyles } from "discord.js";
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
  for (const film of event.films) {
    const details = [escapeMarkdown(film.overview.trim()).slice(0, 700) || "No synopsis available."];
    const metadata = [
      film.rating !== null && film.rating !== undefined ? `TMDB rating: **${film.rating.toFixed(1)}/10**` : "TMDB rating unavailable",
      ...movieNightFilmLinks(film),
      film.trailerUrl ? `[Trailer](${film.trailerUrl})` : undefined,
    ].filter(Boolean);
    if (metadata.length) details.push(metadata.join(" · "));
    embed.addFields({ name: escapeMarkdown(movieNightFilmName(film)).slice(0, 256), value: details.join("\n").slice(0, 1024) });
  }
  const poster = event.films[0]?.posterUrl;
  if (poster) embed.setThumbnail(poster);
  return {
    content: !cancelled && event.discordEventId ? movieNightEventUrl(event.guildId, event.discordEventId) : undefined,
    embeds: [embed], components: [],
  };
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
