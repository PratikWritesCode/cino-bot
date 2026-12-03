import type { LetterboxdLookup } from "../../modules/entertainment/services/title-search.js";

const letterboxdOrigin = "https://letterboxd.com";

export const findLetterboxdUrl: LetterboxdLookup = async (mediaType, id, imdbId) => {
  const paths: string[] = [];
  if (imdbId) paths.push(`/imdb/${imdbId}/`);
  // Letterboxd's TMDB movie shortcut can import a missing film.
  if (mediaType === "tv") paths.push(`/tmdb/${id}/tv`);
  const signal = AbortSignal.timeout(2500);

  for (const path of paths) {
    try {
      const response = await fetch(new URL(path, letterboxdOrigin), { redirect: "manual", signal });
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || response.status < 300 || response.status >= 400) continue;

      const target = new URL(location, letterboxdOrigin);
      if (target.origin === letterboxdOrigin && /^\/film\/[a-z0-9-]+\/?$/i.test(target.pathname)) {
        return new URL(target.pathname, letterboxdOrigin).href;
      }
    } catch {
      if (signal.aborted) break;
    }
  }

  return undefined;
};
