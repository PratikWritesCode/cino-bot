import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from "discord.js";
import type { MediaType, TitleSummary } from "../entertainment/services/title-search.js";
import { watchlistNames, watchlists, type Watchlist } from "./watchlist.js";

export const watchlistPrefix = "cino:watchlist:";

export function titleLabel({ name, year }: TitleSummary): string {
  return year ? `${name} (${year})` : name;
}

export function createWatchlistButton(mediaType: MediaType, id: number) {
  return new ButtonBuilder()
    .setCustomId(`${watchlistPrefix}open:${mediaType}:${id}`)
    .setLabel("Save to list")
    .setStyle(ButtonStyle.Secondary);
}

export function createWatchlistMenu(mediaType: MediaType, id: number, existing: Watchlist[]) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(watchlists.map((list) =>
    new ButtonBuilder()
      .setCustomId(`${watchlistPrefix}save:${list}:${mediaType}:${id}`)
      .setLabel(watchlistNames[list])
      .setDisabled(existing.includes(list))
      .setStyle(ButtonStyle.Secondary),
  ));
}

export function createTitlePicker(
  action: "view" | `pick:${Watchlist}` | `remove:${Watchlist}:${number}:${string}`,
  placeholder: string,
  candidates: TitleSummary[],
) {
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`${watchlistPrefix}${action}`)
      .setPlaceholder(placeholder)
      .addOptions(candidates.map(({ name, year, mediaType, id }) => ({
        label: name.slice(0, 100),
        description: [mediaType === "movie" ? "Movie" : "TV show", year].filter(Boolean).join(" · "),
        value: `${mediaType}:${id}`,
      }))),
  );
}

export function createWatchlistPagination(list: Watchlist, userId: string, page: number, hasNext: boolean) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${watchlistPrefix}page:${list}:${Math.max(0, page - 1)}:${userId}`)
      .setLabel("Previous")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page === 0),
    new ButtonBuilder()
      .setCustomId(`${watchlistPrefix}page:${list}:${page + 1}:${userId}`)
      .setLabel("Next")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!hasNext),
  );
}
