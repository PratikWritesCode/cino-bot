export const lootCatalog = {
  "ticket-stub": { name: "Ticket Stub", value: 8 },
  "prop-bolt": { name: "Prop Bolt", value: 10 },
  "stunt-mask": { name: "Stunt Mask", value: 25 },
  "projection-tag": { name: "Projection Booth Tag", value: 30 },
  "signed-clapperboard": { name: "Signed Clapperboard", value: 150 },
  "golden-film-reel": { name: "Golden Film Reel", value: 900 },
  "backlot-case": { name: "Sealed Prop Case", value: 8 },
  "waterlogged-script": { name: "Waterlogged Script", value: 8 },
  "brass-key": { name: "Brass Key", value: 10 },
  "sunken-film-reel": { name: "Sunken Film Reel", value: 25 },
  "coral-ticket": { name: "Coral Cinema Ticket", value: 30 },
  "pearl-lens": { name: "Pearl Lens", value: 150 },
  "lost-premiere-trophy": { name: "Lost Premiere Trophy", value: 900 },
  "dive-case": { name: "Sealed Dive Case", value: 8 },
  "glow-frame": { name: "Glow-in-the-Dark Film Frame", value: 12 },
  "abyssal-marquee": { name: "Abyssal Marquee Letter", value: 50 },
  "midnight-projector": { name: "Midnight Projector", value: 250 },
  "black-pearl-camera": { name: "Black Pearl Camera", value: 1_200 },
} as const;

export type LootId = keyof typeof lootCatalog;

export const gearCatalog = {
  "prop-magnet": {
    name: "Prop Magnet",
    price: 2_000,
    description: "Adds a 20% chance for an extra prop when you find an item in the Backlot.",
  },
  "dive-lantern": {
    name: "Dive Lantern",
    price: 4_000,
    description: "Unlocks Deep Dive and its exclusive loot.",
  },
} as const;

export type GearId = keyof typeof gearCatalog;

interface LootPool {
  common: readonly LootId[];
  uncommon: readonly LootId[];
  rare: LootId;
  jackpot: LootId;
}

export const searchPools = {
  scavenge: {
    name: "Backlot",
    cooldownSeconds: 45,
    common: ["ticket-stub", "prop-bolt"],
    uncommon: ["stunt-mask", "backlot-case"],
    rare: "signed-clapperboard",
    jackpot: "golden-film-reel",
  },
  dive: {
    name: "Flooded Set",
    cooldownSeconds: 60,
    common: ["waterlogged-script", "brass-key"],
    uncommon: ["sunken-film-reel", "dive-case"],
    rare: "pearl-lens",
    jackpot: "lost-premiere-trophy",
  },
  deep: {
    name: "Deep Dive",
    cooldownSeconds: 60,
    common: ["waterlogged-script", "glow-frame"],
    uncommon: ["abyssal-marquee", "dive-case"],
    rare: "midnight-projector",
    jackpot: "black-pearl-camera",
  },
} as const satisfies Record<string, LootPool & { name: string; cooldownSeconds: number }>;

export const casePools = {
  "backlot-case": {
    common: searchPools.scavenge.common,
    uncommon: ["stunt-mask", "projection-tag"],
    rare: searchPools.scavenge.rare,
  },
  "dive-case": {
    common: searchPools.dive.common,
    uncommon: ["sunken-film-reel", "coral-ticket"],
    rare: searchPools.dive.rare,
  },
} as const satisfies Partial<Record<LootId, Omit<LootPool, "jackpot">>>;

export type CaseId = keyof typeof casePools;

export const collectionSets = [
  {
    name: "Backlot",
    trophy: "Backlot Collector",
    items: ["ticket-stub", "prop-bolt", "stunt-mask", "projection-tag", "signed-clapperboard", "golden-film-reel"],
  },
  {
    name: "Flooded Set",
    trophy: "Flooded Set Collector",
    items: ["waterlogged-script", "brass-key", "sunken-film-reel", "coral-ticket", "pearl-lens", "lost-premiere-trophy"],
  },
] as const satisfies readonly { name: string; trophy: string; items: readonly LootId[] }[];

export function isLootId(id: string | null): id is LootId {
  return id !== null && Object.hasOwn(lootCatalog, id);
}

export function isGearId(id: string | null): id is GearId {
  return id !== null && Object.hasOwn(gearCatalog, id);
}

export function isCaseId(id: string | null): id is CaseId {
  return id !== null && Object.hasOwn(casePools, id);
}
