import { setTimeout as delay } from "node:timers/promises";
import { defaultWatchRegion, TitleServiceUnavailableError, tmdbTitleUrl, trendingChartSize, type EntertainmentServices, type MediaType, type TitleDetails, type TitleDiscovery, type TitleResult, type TitleSearch, type TitleSummary, type WatchOptions } from "../../modules/entertainment/services/title-search.js";

interface SearchResult {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null };
}

interface SearchPage {
  results: SearchResult[];
  total_pages?: number;
}

interface TmdbWatchOptions {
  flatrate?: { provider_name?: string }[];
  free?: { provider_name?: string }[];
  ads?: { provider_name?: string }[];
  rent?: { provider_name?: string }[];
  buy?: { provider_name?: string }[];
}

interface TmdbDetails extends SearchResult {
  genres?: { name?: string }[];
  runtime?: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  status?: string;
  created_by?: { name?: string }[];
  credits?: {
    cast?: { name?: string }[];
    crew?: { name?: string; job?: string }[];
  };
  videos?: { results?: { site?: string; type?: string; official?: boolean; key?: string }[] };
  "watch/providers"?: { results?: Record<string, TmdbWatchOptions> };
}

function uniqueNames(names: readonly (string | undefined)[]): string[] {
  return [...new Set(names.map((name) => name?.trim()).filter((name): name is string => Boolean(name)))];
}

function watchOptions(results: Record<string, TmdbWatchOptions> | undefined, region: string): WatchOptions | null {
  if (!results) {
    return null;
  }

  const providers = results[region];
  const names = (items: TmdbWatchOptions["flatrate"] = []) => uniqueNames(items.map(({ provider_name }) => provider_name));
  return {
    subscription: names(providers?.flatrate),
    free: uniqueNames([...names(providers?.free), ...names(providers?.ads)]),
    rent: names(providers?.rent),
    buy: names(providers?.buy),
  };
}

function mapDetails(details: TmdbDetails, date: string | undefined, region: string): TitleDetails {
  const trailer = details.videos?.results?.find(({ site, type, official, key }) =>
    site === "YouTube" && type === "Trailer" && official && key && /^[A-Za-z0-9_-]{11}$/.test(key),
  );
  return {
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    genres: uniqueNames(details.genres?.map(({ name }) => name) ?? []),
    cast: uniqueNames(details.credits?.cast?.map(({ name }) => name) ?? []).slice(0, 5),
    directors: uniqueNames(details.credits?.crew?.filter(({ job }) => job === "Director").map(({ name }) => name) ?? []),
    creators: uniqueNames(details.created_by?.map(({ name }) => name) ?? []),
    runtimeMinutes: details.runtime && details.runtime > 0 ? details.runtime : null,
    seasons: details.number_of_seasons ?? null,
    episodes: details.number_of_episodes ?? null,
    status: details.status?.trim() || null,
    trailerUrl: trailer?.key ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
    watch: watchOptions(details["watch/providers"]?.results, region),
  };
}

function networkErrorCodes(error: unknown): string[] {
  if (!(error instanceof Error)) {
    return [];
  }

  const codes = networkErrorCodes(error.cause);
  if (error instanceof AggregateError) {
    codes.push(...error.errors.flatMap(networkErrorCodes));
  }
  if ("code" in error && typeof error.code === "string" && /^[A-Z0-9_]{2,40}$/.test(error.code)) {
    codes.push(error.code);
  }
  return codes;
}

function imdbIdFrom(result: SearchResult): string | undefined {
  return [result.external_ids?.imdb_id, result.imdb_id]
    .find((id): id is string => typeof id === "string" && /^tt\d{7,}$/.test(id));
}

function summarizeTitle(result: SearchResult, mediaType: MediaType): TitleSummary | null {
  const isMovie = mediaType === "movie";
  const title = isMovie ? result.title : result.name;
  const name = typeof title === "string" ? title.trim() : "";
  if (!name || !Number.isSafeInteger(result.id) || result.id < 1) {
    return null;
  }
  const date = isMovie ? result.release_date : result.first_air_date;
  return { id: result.id, mediaType, name, year: date?.match(/^\d{4}(?=-)/)?.[0] ?? null, imdbId: imdbIdFrom(result) };
}

function titleResult(summary: TitleSummary, result: SearchResult, details: TmdbDetails | null, region: string): TitleResult {
  const dateField = summary.mediaType === "movie" ? "release_date" : "first_air_date";
  const titleData = details ?? result;
  const date = titleData[dateField] || result[dateField];
  const poster = titleData.poster_path || result.poster_path;
  const backdrop = titleData.backdrop_path || result.backdrop_path;
  return {
    id: summary.id,
    name: summary.name,
    year: date?.match(/^\d{4}(?=-)/)?.[0] ?? null,
    overview: titleData.overview || result.overview || "",
    rating: (titleData.vote_count ?? result.vote_count ?? 0) > 0 ? titleData.vote_average ?? result.vote_average ?? null : null,
    posterUrl: poster ? `https://image.tmdb.org/t/p/w500${poster}` : null,
    backdropUrl: backdrop ? `https://image.tmdb.org/t/p/w1280${backdrop}` : null,
    detailsUrl: tmdbTitleUrl(summary.mediaType, summary.id),
    imdbId: imdbIdFrom(titleData) ?? summary.imdbId,
    details: details ? mapDetails(details, date, region) : undefined,
  };
}

export function createTmdbClient(token: string): EntertainmentServices & TitleDiscovery {
  async function request(path: string, parameters: Record<string, string>, operation: string, allowMissing = false, timeoutMs = 5000): Promise<unknown> {
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.search = new URLSearchParams({ language: "en-US", ...parameters }).toString();
    const signal = AbortSignal.timeout(timeoutMs);
    const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };

    for (let attempt = 1; ; attempt++) {
      let response: Response | undefined;
      try {
        response = await fetch(url, { headers, signal });
        if (response.ok) {
          return await response.json();
        }
      } catch (error) {
        const codes = new Set(networkErrorCodes(error));
        if (attempt < 3 && !signal.aborted && codes.has("ECONNRESET")) {
          await delay(250 * attempt);
          continue;
        }

        const reason = response
          ? (signal.aborted ? "timed out reading the response" : "could not read the JSON response")
          : (signal.aborted ? "timed out" : "could not connect");
        const suffix = codes.size ? ` (${[...codes].join(", ")})` : "";
        const message = `${operation} ${reason}${suffix}.`;
        if (!response || signal.aborted) {
          throw new TitleServiceUnavailableError(message, { cause: error });
        }
        throw new Error(message, { cause: error });
      }

      if (allowMissing && response.status === 404) return null;
      if (response.status === 429 || response.status >= 500) {
        throw new TitleServiceUnavailableError(`${operation} returned HTTP ${response.status}.`);
      }
      const hint = response.status === 401
        ? " Check that TMDB_READ_ACCESS_TOKEN contains the API Read Access Token."
        : "";
      throw new Error(`${operation} returned HTTP ${response.status}.${hint}`);
    }
  }

  async function fetchDetails(mediaType: MediaType, id: number): Promise<TmdbDetails | null> {
    const operation = `TMDB ${mediaType} details`;
    const response = await request(`${mediaType}/${id}`, {
      append_to_response: "credits,videos,watch/providers,external_ids",
    }, operation, true) as TmdbDetails | null;
    if (response && response.id !== id) {
      throw new Error(`${operation} returned an invalid title.`);
    }
    return response;
  }

  async function search(mediaType: MediaType | "multi", query: string, page = 1, timeoutMs?: number): Promise<SearchPage> {
    const operation = `TMDB ${mediaType} search`;
    const body = await request(`search/${mediaType}`, {
      query, include_adult: "false", page: page.toString(),
    }, operation, false, timeoutMs) as SearchPage | null;
    if (!Array.isArray(body?.results)) {
      throw new Error(`${operation} returned an invalid results list.`);
    }
    return body;
  }

  const searchTitle: TitleSearch = async (mediaType, query, region = defaultWatchRegion.code) => {
    const { results: [result] } = await search(mediaType, query);
    if (!result) {
      return null;
    }

    const summary = summarizeTitle(result, mediaType);
    if (!summary) {
      throw new Error(`TMDB ${mediaType} search returned an invalid title result.`);
    }

    try {
      return titleResult(summary, result, await fetchDetails(mediaType, summary.id), region);
    } catch (error) {
      console.warn(error instanceof Error ? error.message : `TMDB ${mediaType} details could not be loaded.`);
      return titleResult(summary, result, null, region);
    }
  };

  const suggestionCache = new Map<string, { expires: number; titles: TitleSummary[] }>();
  const pending = new Map<string, Promise<TitleSummary[]>>();
  let retryAfter = 0;

  async function suggestions(mediaType: MediaType, query: string): Promise<TitleSummary[]> {
    const key = mediaType + ":" + query.toLowerCase();
    const cached = suggestionCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.titles;
    const existing = pending.get(key);
    if (existing) return existing;
    if (Date.now() < retryAfter || pending.size >= 8) return [];

    // Slow results can still serve a later interaction from cache.
    const lookup = search(mediaType, query, 1, 3000).then(({ results }) => {
      const titles = results.flatMap(result => {
        const title = result && summarizeTitle(result, mediaType);
        return title ? [title] : [];
      });
      suggestionCache.delete(key);
      if (suggestionCache.size >= 200) suggestionCache.delete(suggestionCache.keys().next().value!);
      suggestionCache.set(key, { expires: Date.now() + 5 * 60_000, titles });
      return titles;
    }).catch((error: unknown) => {
      if (Date.now() >= retryAfter) retryAfter = Date.now() + 10_000;
      throw error;
    }).finally(() => pending.delete(key));
    pending.set(key, lookup);
    return lookup;
  }

  return {
    searchTitle,
    searchMovieSuggestions: query => suggestions("movie", query),
    searchTvSuggestions: query => suggestions("tv", query),
    async getTrendingTitles(mediaType, period) {
      const operation = `TMDB trending ${mediaType}`;
      const body = await request(`trending/${mediaType}/${period}`, {}, operation) as SearchPage | null;
      if (!Array.isArray(body?.results)) {
        throw new Error(`${operation} returned an invalid results list.`);
      }

      const titles = new Map<number, TitleSummary>();
      for (const result of body.results) {
        const title = result && summarizeTitle(result, mediaType);
        if (title && !titles.has(title.id)) titles.set(title.id, title);
        if (titles.size === trendingChartSize) break;
      }
      return [...titles.values()];
    },
    async getRecommendationCandidates(mediaType, filters) {
      const operation = `TMDB ${mediaType} recommendations`;
      const parameters: Record<string, string> = {
        include_adult: "false",
        sort_by: "popularity.desc",
        "vote_count.gte": mediaType === "movie" ? "50" : "20",
        [mediaType === "movie" ? "primary_release_date.lte" : "first_air_date.lte"]: new Date().toISOString().slice(0, 10),
      };
      if (filters.genres.length) parameters.with_genres = filters.genres.join(",");
      if (filters.excludedGenres.length) parameters.without_genres = filters.excludedGenres.join(",");
      if (filters.language) parameters.with_original_language = filters.language;
      if (filters.maxMinutes !== undefined) parameters["with_runtime.lte"] = filters.maxMinutes.toString();

      async function discover(page: number) {
        const body = await request(`discover/${mediaType}`, { ...parameters, page: page.toString() }, operation) as SearchPage | null;
        if (!Array.isArray(body?.results)) throw new Error(`${operation} returned an invalid results list.`);
        return body;
      }

      const firstPage = await discover(1);
      const pageCount = Math.min(firstPage.total_pages ?? 1, 10);
      const extraResults = pageCount > 1
        ? (await discover(2 + Math.floor(Math.random() * (pageCount - 1)))).results
        : [];
      const candidates = new Map<number, TitleSummary>();
      for (const result of [...firstPage.results, ...extraResults]) {
        const title = result && summarizeTitle(result, mediaType);
        if (title) candidates.set(title.id, title);
      }
      return [...candidates.values()];
    },
    async getTitleDetails(mediaType, id) {
      const details = await fetchDetails(mediaType, id);
      if (!details) return null;
      const summary = summarizeTitle(details, mediaType);
      if (!summary) throw new Error(`TMDB ${mediaType} details returned an invalid title.`);
      return titleResult(summary, details, details, defaultWatchRegion.code);
    },
    async searchCandidates(query) {
      const summaries = new Map<string, TitleSummary>();
      for (let page = 1; page <= 3; page++) {
        const { results, total_pages } = await search("multi", query, page);
        for (const result of results) {
          if (result?.media_type !== "movie" && result?.media_type !== "tv") continue;
          const summary = summarizeTitle(result, result.media_type);
          if (!summary) continue;
          const key = `${summary.mediaType}:${summary.id}`;
          if (!summaries.has(key)) summaries.set(key, summary);
          if (summaries.size === 7) return [...summaries.values()];
        }
        if (page >= (total_pages ?? 1)) break;
      }
      return [...summaries.values()];
    },
    async getTitleSummary(mediaType, id) {
      const operation = `TMDB ${mediaType} details`;
      const result = await request(`${mediaType}/${id}`, { append_to_response: "external_ids" }, operation) as SearchResult | null;
      const summary = result?.id === id ? summarizeTitle(result, mediaType) : null;
      if (!summary) throw new Error(`${operation} returned an invalid title.`);
      return summary;
    },
  };
}
