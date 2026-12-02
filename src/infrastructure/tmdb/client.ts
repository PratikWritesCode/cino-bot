import { setTimeout as delay } from "node:timers/promises";
import { defaultWatchRegion, type TitleDetails, type TitleSearch, type WatchOptions } from "../../modules/entertainment/services/title-search.js";

interface SearchResult {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
}

interface TmdbWatchOptions {
  flatrate?: { provider_name?: string }[];
  free?: { provider_name?: string }[];
  ads?: { provider_name?: string }[];
  rent?: { provider_name?: string }[];
  buy?: { provider_name?: string }[];
  link?: string;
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
  const link = providers?.link && URL.canParse(providers.link) ? new URL(providers.link) : null;
  return {
    subscription: names(providers?.flatrate),
    free: uniqueNames([...names(providers?.free), ...names(providers?.ads)]),
    rent: names(providers?.rent),
    buy: names(providers?.buy),
    url: link?.origin === "https://www.themoviedb.org" ? link.href : null,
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

export function createTmdbSearch(token: string): TitleSearch {
  async function request(path: string, parameters: Record<string, string>, operation: string): Promise<unknown> {
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.search = new URLSearchParams({ language: "en-US", ...parameters }).toString();
    const signal = AbortSignal.timeout(5000);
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
        throw new Error(`${operation} ${reason}${suffix}.`, { cause: error });
      }

      const hint = response.status === 401
        ? " Check that TMDB_READ_ACCESS_TOKEN contains the API Read Access Token."
        : "";
      throw new Error(`${operation} returned HTTP ${response.status}.${hint}`);
    }
  }

  return async (mediaType, query, region = defaultWatchRegion) => {
    const operation = `TMDB ${mediaType} search`;
    const body = await request(`search/${mediaType}`, { query, include_adult: "false" }, operation) as { results?: SearchResult[] } | null;
    if (!Array.isArray(body?.results)) {
      throw new Error(`${operation} returned an invalid results list.`);
    }
    const result = body.results[0];
    if (!result) {
      return null;
    }

    const title = mediaType === "movie" ? result.title : result.name;
    const name = typeof title === "string" ? title.trim() : "";
    if (!name || !Number.isSafeInteger(result.id)) {
      throw new Error(`${operation} returned an invalid title result.`);
    }

    const detailsOperation = `TMDB ${mediaType} details`;
    const dateField = mediaType === "movie" ? "release_date" : "first_air_date";
    let titleData = result;
    let details: TitleDetails | undefined;
    try {
      const response = await request(`${mediaType}/${result.id}`, {
        append_to_response: "credits,videos,watch/providers",
      }, detailsOperation) as TmdbDetails | null;
      if (response?.id !== result.id) {
        throw new Error(`${detailsOperation} returned an invalid title.`);
      }
      details = mapDetails(response, response[dateField] || result[dateField], region);
      titleData = response;
    } catch (error) {
      console.warn(error instanceof Error ? error.message : `${detailsOperation} could not be loaded.`);
    }

    const date = titleData[dateField] || result[dateField];
    const poster = titleData.poster_path || result.poster_path;

    return {
      name,
      year: date?.match(/^\d{4}(?=-)/)?.[0] ?? null,
      overview: titleData.overview || result.overview || "",
      rating: (titleData.vote_count ?? result.vote_count ?? 0) > 0 ? titleData.vote_average ?? result.vote_average ?? null : null,
      posterUrl: poster ? `https://image.tmdb.org/t/p/w500${poster}` : null,
      detailsUrl: `https://www.themoviedb.org/${mediaType}/${result.id}`,
      details,
    };
  };
}
