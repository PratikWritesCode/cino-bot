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
  searchCandidates(query: string): Promise<TitleSummary[]>;
  getTitleSummary(mediaType: MediaType, id: number): Promise<TitleSummary>;
  getTitleDetails(mediaType: MediaType, id: number): Promise<TitleResult | null>;
}
