import { setTimeout as delay } from "node:timers/promises";
import { formatEmoji, Routes, type BaseInteraction, type Client, type RESTGetAPIGuildEmojisResult } from "discord.js";

export type EmojiContext = Pick<BaseInteraction, "client" | "guild">;
export type GuildEmojiContext = EmojiContext & Pick<BaseInteraction, "guildId">;

const refreshIntervalMs = 60_000;
type Refresh = { retryAt: number; result: Promise<string | undefined> };
const refreshes = new WeakMap<Client, Map<string, Refresh>>();

export function findCustomEmoji({ client, guild }: EmojiContext, name: string): string | undefined {
  const emoji = client.application?.emojis.cache.find((emoji) => emoji.name === name)
    ?? guild?.emojis.cache.find((emoji) => emoji.name === name && emoji.available !== false);
  return emoji?.toString();
}

async function fetchServerEmoji(client: Client, guildId: string, name: string): Promise<string | undefined> {
  const emojis = await client.rest.get(Routes.guildEmojis(guildId)) as RESTGetAPIGuildEmojisResult;
  const emoji = emojis.find((emoji) => emoji.name === name && emoji.available !== false);
  return emoji?.id ? formatEmoji({ id: emoji.id, name, animated: emoji.animated }) : undefined;
}

export async function findOrRefreshCustomEmoji(
  { client, guild, guildId }: GuildEmojiContext,
  name: string,
  timeoutMs: number,
): Promise<string | undefined> {
  const serverEmoji = guild?.emojis.cache.find((emoji) => emoji.name === name && emoji.available !== false);
  if (serverEmoji) return serverEmoji.toString();

  const appManager = client.application?.emojis;
  const appEmoji = appManager?.cache.find((emoji) => emoji.name === name)?.toString();
  if (!guildId && appEmoji) return appEmoji;

  const key = `${guildId ?? ""}:${name}`;
  let cache = refreshes.get(client);
  if (!cache) {
    cache = new Map();
    refreshes.set(client, cache);
  }
  let refresh = cache.get(key);
  const now = Date.now();
  if (!refresh || refresh.retryAt <= now) {
    const serverLookup = guildId ? fetchServerEmoji(client, guildId, name).catch(() => undefined) : undefined;
    const appLookup = appEmoji ?? appManager?.fetch().then(
      (emojis) => emojis.find((emoji) => emoji.name === name)?.toString(),
      () => undefined,
    );
    const result = Promise.resolve(serverLookup).then((server) => server ?? appLookup);
    refresh = { retryAt: now + refreshIntervalMs, result };
    cache.set(key, refresh);
  }

  // Let the cache refresh in the background if Discord takes too long to answer an interaction.
  return Promise.race([refresh.result, delay(timeoutMs, appEmoji, { ref: false })]);
}
