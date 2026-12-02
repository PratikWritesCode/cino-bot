export type MediaType = "movie" | "tv";

export const defaultWatchRegion = "IN";

const watchRegionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });

export function watchRegionName(region: string): string | undefined {
  return /^[A-Z]{2}$/.test(region) && region !== "ZZ" ? watchRegionNames.of(region) : undefined;
}

export interface WatchOptions {
  subscription: string[];
  free: string[];
  rent: string[];
  buy: string[];
  url: string | null;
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
  name: string;
  year: string | null;
  overview: string;
  rating: number | null;
  posterUrl: string | null;
  detailsUrl: string;
  details?: TitleDetails;
}

export type TitleSearch = (mediaType: MediaType, query: string, region?: string) => Promise<TitleResult | null>;

export interface EntertainmentServices {
  searchTitle: TitleSearch;
}
