import type { MediaType, TitleDiscovery, TitleSummary } from "../entertainment/services/title-search.js";

export const watchlistNames = {
  favourites: "Favourites",
  watching: "Currently watching",
  wishlist: "Wishlist",
  watched: "Watched",
} as const;

export type Watchlist = keyof typeof watchlistNames;
export type ViewingStatus = Exclude<Watchlist, "favourites">;

export function isWatchlist(value: string | undefined): value is Watchlist {
  return value !== undefined && Object.hasOwn(watchlistNames, value);
}

export const watchlists = Object.keys(watchlistNames).filter(isWatchlist);
export const watchlistUnavailable = "Watchlists are currently unavailable.";

export interface SavedTitle extends TitleSummary {
  watchedAt?: Date;
}

export interface WatchlistStore {
  memberships(userId: string, mediaType: MediaType, id: number): Promise<Watchlist[]>;
  /** Returns the lists containing this title immediately before the save. */
  save(userId: string, list: Watchlist, title: TitleSummary): Promise<Watchlist[]>;
  otherSavers(userId: string, mediaType: MediaType, id: number): Promise<string[]>;
  remove(userId: string, list: Watchlist, mediaType: MediaType, id: number): Promise<boolean>;
  count(userId: string, list: Watchlist): Promise<number>;
  list(userId: string, list: Watchlist, offset: number, limit: number): Promise<SavedTitle[]>;
  watchedIds(userId: string, mediaType: MediaType, ids: readonly number[]): Promise<number[]>;
}

export interface WatchlistServices extends TitleDiscovery {
  watchlistStore?: WatchlistStore;
}
