import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, MessageFlags,
  type ButtonInteraction, type Guild, type User,
} from "discord.js";
import type { MediaType, TitleSummary } from "../entertainment/services/title-search.js";
import { titleLabel, watchlistPrefix } from "./components.js";
import { watchlistNames, type Watchlist, type WatchlistStore } from "./watchlist.js";

import { cinoFeedChannelId as channelId } from "../../discord/cino-feed.js";

const pageSize = 20;
type Reference = { mediaType: MediaType; id: number };

async function matchingMembers(guild: Guild, store: WatchlistStore, saver: string, title: Reference) {
  const candidates = await store.otherSavers(saver, title.mediaType, title.id);
  const matches: string[] = [];
  // Watchlists are global. Request only the matching IDs in Discord's supported batches.
  for (let start = 0; start < candidates.length; start += 100) {
    const batch = candidates.slice(start, start + 100);
    const members = await guild.members.fetch({ user: batch, time: 5000 });
    matches.push(...batch.filter(id => members.has(id) && !members.get(id)?.user.bot));
  }
  return matches;
}

function matchButton(title: Reference, saver: string, label: string, page = 0) {
  return new ButtonBuilder().setStyle(ButtonStyle.Secondary).setLabel(label)
    .setCustomId(`${watchlistPrefix}matches:${title.mediaType}:${title.id}:${saver}:${page}`);
}

export async function watchlistActivity(
  guild: Guild, store: WatchlistStore, user: User, list: Watchlist, title: TitleSummary,
) {
  // Only saves made in the server that owns the activity channel are announced.
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isSendable()) return;
  const members = await matchingMembers(guild, store, user.id, title).catch((error: unknown) => {
    console.warn("Watchlist member lookup failed.", error instanceof Error ? error.message : "");
    return [];
  });
  const count = members.length;
  const kind = title.mediaType === "movie" ? "movie" : "show";
  const note = count ? `**${count}** other ${count === 1 ? "member has" : "members have"} also saved this ${kind}.` : "";
  const details = new ButtonBuilder().setStyle(ButtonStyle.Secondary)
    .setLabel("View details").setCustomId(`${watchlistPrefix}details:${title.mediaType}:${title.id}`);
  const matches = count ? [matchButton(title, user.id, "View who")] : [];
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(details, ...matches);
  const summary = `\`${user.username}\` added **${escapeMarkdown(titleLabel(title)).slice(0, 200)}** to their **${watchlistNames[list]}** list.`;
  void channel.send({
    content: [summary, note].filter(Boolean).join("\n"), components: [buttons], allowedMentions: { parse: [] },
  }).catch((error: unknown) => console.warn("Watchlist announcement failed.", error instanceof Error ? error.message : ""));
  return { note, components: count ? [new ActionRowBuilder<ButtonBuilder>().addComponents(matches)] : [] };
}

export async function showMatches(interaction: ButtonInteraction, store: WatchlistStore, title: Reference,
  saver: string, requestedPage: number) {
  const guild = interaction.guild;
  if (!guild?.channels.cache.has(channelId)) {
    await interaction.reply({ content: "This list is unavailable here.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.message.flags.has(MessageFlags.Ephemeral)) await interaction.deferUpdate();
  else await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const members = await matchingMembers(guild, store, saver, title);
  const pages = Math.max(1, Math.ceil(members.length / pageSize));
  const page = Math.min(requestedPage, pages - 1);
  const names = members.slice(page * pageSize, (page + 1) * pageSize).map(id => `<@${id}>`);
  const components = pages > 1 ? [new ActionRowBuilder<ButtonBuilder>().addComponents(
    matchButton(title, saver, "Previous", Math.max(0, page - 1)).setDisabled(page === 0),
    matchButton(title, saver, "Next", page + 1).setDisabled(page + 1 >= pages),
  )] : [];
  await interaction.editReply({
    content: names.length ? `**Also saved this title** · ${members.length} · Page ${page + 1}/${pages}\n${names.join("\n")}`
      : "No other members currently have this title on their lists.",
    components, allowedMentions: { parse: [] },
  });
}
