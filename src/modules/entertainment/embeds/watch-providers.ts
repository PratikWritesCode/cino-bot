import type { WatchOptions } from "../services/title-search.js";

const platforms = [
  { name: "Netflix", emoji: "fc_netflix", url: "https://www.netflix.com/",
    aliases: ["netflix", "netflix standard with ads", "netflix basic with ads"] },
  { name: "Prime Video", emoji: "fc_primevideo", url: "https://www.primevideo.com/",
    aliases: ["amazon prime video", "prime video", "amazon video", "amazon prime video with ads", "amazon prime video free with ads"] },
  { name: "Apple TV", emoji: "fc_appletv", url: "https://tv.apple.com/",
    aliases: ["apple tv", "apple tv+", "apple tv plus", "apple tv store", "apple itunes"] },
  { name: "Disney+", emoji: "fc_disneytv", url: "https://www.disneyplus.com/",
    aliases: ["disney plus", "disney+", "disney plus with ads", "disney+ with ads"] },
  { name: "JioHotstar", emoji: "fc_jiostar", url: "https://www.hotstar.com/",
    aliases: ["jiohotstar", "jio hotstar", "hotstar", "disney plus hotstar", "disney+ hotstar"] },
  { name: "ZEE5", emoji: "fc_zee5", url: "https://www.zee5.com/",
    aliases: ["zee5", "zee 5"] },
];

export function createWatchField(
  watch: WatchOptions | null,
  regionName: string,
  findEmoji: (name: string) => string | undefined,
) {
  const name = `Where to watch · ${regionName}`;
  if (!watch) {
    return { name, value: "Watch listings unavailable." };
  }

  const categories = [
    { label: "Subscription", names: watch.subscription },
    { label: "Free / with ads", names: watch.free },
    { label: "Rent", names: watch.rent },
    { label: "Buy", names: watch.buy },
  ];
  const offers = new Map<(typeof platforms)[number], Set<string>>();

  for (const category of categories) {
    for (const providerName of category.names) {
      const platform = platforms.find(({ aliases }) => aliases.includes(providerName.toLowerCase()));
      if (!platform) {
        continue;
      }

      const labels = offers.get(platform) ?? new Set<string>();
      labels.add(category.label);
      offers.set(platform, labels);
    }
  }

  const platformRows = Array.from(offers, ([platform, labels]) => {
    const emoji = findEmoji(platform.emoji);
    return `${emoji ? `${emoji} ` : ""}[${platform.name}](${platform.url}) · ${[...labels].join(", ")}`;
  });
  return { name, value: platformRows.join("\n") || "No supported platforms listed for this region." };
}
