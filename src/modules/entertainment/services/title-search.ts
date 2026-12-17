import type { RecommendationFilters } from "./recommendation-filters.js";

export type MediaType = "movie" | "tv";
export type TrendingPeriod = "day" | "week";
export const trendingChartSize = 20;

export class TitleServiceUnavailableError extends Error {}

export interface TitleSummary {
  id: number;
  mediaType: MediaType;
  name: string;
  year: string | null;
  imdbId?: string;
}

export const defaultWatchRegion = { code: "US", name: "United States" } as const;

export function tmdbTitleUrl(mediaType: MediaType, id: number): string {
  return `https://www.themoviedb.org/${mediaType}/${id}`;
}

export interface WatchOptions {
  subscription: string[];
  free: string[];
  rent: string[];
  buy: string[];
}

export interface TitleDetails {
  date: string | null;
  genres: string[];
  cast: string[];
  directors: string[];
  creators: string[];
  runtimeMinutes: number | null;
  seasons: number | null;
  episodes: number | null;
  status: string | null;
  trailerUrl: string | null;
  watch: WatchOptions | null;
}

export interface TitleResult {
  id: number;
  name: string;
  year: string | null;
  overview: string;
  rating: number | null;
  posterUrl: string | null;
  backdropUrl?: string | null;
  detailsUrl: string;
  imdbId?: string;
  letterboxdUrl?: string;
  details?: TitleDetails;
}

export type TitleSearch = (mediaType: MediaType, query: string, region?: string) => Promise<TitleResult | null>;
export type LetterboxdLookup = (mediaType: MediaType, id: number, imdbId?: string) => Promise<string | undefined>;

export interface EntertainmentServices {
  searchTitle: TitleSearch;
  findLetterboxdUrl?: LetterboxdLookup;
  getTrendingTitles(mediaType: MediaType, period: TrendingPeriod): Promise<TitleSummary[]>;
  getRecommendationCandidates(mediaType: MediaType, filters: RecommendationFilters): Promise<TitleSummary[]>;
}

export interface TitleDiscovery {
  searchMovieSuggestions(query: string): Promise<TitleSummary[]>;
  searchTvSuggestions(query: string): Promise<TitleSummary[]>;
  searchCandidates(query: string): Promise<TitleSummary[]>;
  getTitleSummary(mediaType: MediaType, id: number): Promise<TitleSummary>;
  getTitleDetails(mediaType: MediaType, id: number): Promise<TitleResult | null>;
}

let nextSuggestionWarning = 0;

export async function titleChoices(query: string, lookup: TitleDiscovery["searchMovieSuggestions"], budgetMs: number) {
  if (query.length < 2 || query.length > 200) return [];
  let timer: NodeJS.Timeout | undefined;
  const titles = budgetMs <= 0 ? [] : await Promise.race([
    lookup(query).catch((error: unknown) => {
      if (Date.now() >= nextSuggestionWarning) {
        nextSuggestionWarning = Date.now() + 30_000;
        console.warn("Title suggestions unavailable.", error instanceof Error ? error.message : "");
      }
      return [];
    }),
    new Promise<TitleSummary[]>(resolve => { timer = setTimeout(() => resolve([]), budgetMs); }),
  ]).finally(() => clearTimeout(timer));
  if (!titles.length) {
    return query.length <= 100 ? [{ name: `Search on submit: ${query}`.slice(0, 100), value: query }] : [];
  }
  return titles.slice(0, 25).map(title => {
    const year = title.year ? ` (${title.year})` : "";
    return { name: title.name.slice(0, 100 - year.length) + year, value: `tmdb:${title.id}` };
  });
}

export function resolveTitle(
  services: Pick<EntertainmentServices, "searchTitle"> & Pick<TitleDiscovery, "getTitleDetails">,
  mediaType: MediaType, query: string,
) {
  const id = /^tmdb:(\d{1,10})$/.exec(query)?.[1];
  return id ? services.getTitleDetails(mediaType, Number(id)) : services.searchTitle(mediaType, query);
}
