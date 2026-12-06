import { randomInt } from "node:crypto";
import { casePools, collectionSets, gearCatalog, isCaseId, isLootId, lootCatalog, searchPools, type CaseId, type GearId, type LootId } from "./loot-catalog.js";

export interface Inventory {
  loot: Partial<Record<LootId, number>>;
  gear: Partial<Record<GearId, number>>;
  discoveries: LootId[];
  nextSearch: Partial<Record<"scavenge" | "dive", Date>>;
}

export const emptyInventory: Inventory = { loot: {}, gear: {}, discoveries: [], nextSearch: {} };
export const searchCooldownSeconds = 30;

export type InventoryAction =
  | { kind: "scavenge" }
  | { kind: "dive"; deep: boolean }
  | { kind: "open"; caseId?: CaseId }
  | { kind: "buy"; gearId: GearId }
  | { kind: "sell"; itemId: LootId; quantity: number }
  | { kind: "sellDuplicates" };

export type InventoryError =
  | { status: "cooldown"; nextAt: Date }
  | { status: "gearRequired" | "alreadyOwned" | "notEnoughCoins" | "notEnoughLoot" | "noDuplicates" | "noCases" | "chooseCase" | "expired" };

export type InventorySuccess =
  | { status: "found"; items: LootId[]; discoveries: LootId[]; coins: number; jackpot: boolean; openedCase?: CaseId }
  | { status: "bought"; gearId: GearId; price: number }
  | { status: "sold"; quantity: number; amount: number };

export type InventoryResult = InventorySuccess | InventoryError;

type InventoryChange =
  | { result: InventoryError }
  | { result: InventorySuccess; inventory: Inventory; balanceChange: number };

export interface InventoryDocument extends Inventory {
  revision: number;
  receipts: { interactionId: string; requestedAt: Date; result: InventorySuccess }[];
}

export interface InventoryStore {
  get(userId: string): Promise<Inventory>;
  apply(userId: string, interactionId: string, requestedAt: Date, action: InventoryAction): Promise<InventoryResult>;
  topTenByNetWorth(): Promise<{ userId: string; netWorth: number }[]>;
}

export function getInventoryValue(inventory: Inventory): number {
  const gearValue = Object.values(inventory.gear).reduce((total, value) => total + value, 0);
  return Object.entries(lootCatalog).reduce(
    (total, [id, { value }]) => total + (inventory.loot[id as LootId] ?? 0) * value,
    gearValue,
  );
}

export function getCollectionProgress(inventory: Inventory) {
  const discovered = new Set(inventory.discoveries);
  return collectionSets.map(({ name, trophy, items }) => {
    const progress = items.map((id) => ({ id, discovered: discovered.has(id) }));
    const count = progress.filter((item) => item.discovered).length;
    return { name, trophy, items: progress, count, completed: count === items.length };
  });
}

type Roll = (upperBound: number) => number;

function pick<T>(items: readonly [T, ...T[]], roll: Roll): T {
  return items[roll(items.length)]!;
}

function search(inventory: Inventory, action: Extract<InventoryAction, { kind: "scavenge" | "dive" }>, requestedAt: Date, roll: Roll): InventoryChange {
  const deep = action.kind === "dive" && action.deep;
  if (deep && inventory.gear["dive-lantern"] === undefined) return { result: { status: "gearRequired" } };

  const nextAt = inventory.nextSearch[action.kind];
  if (nextAt && requestedAt < nextAt) return { result: { status: "cooldown", nextAt } };

  const pool = searchPools[deep ? "deep" : action.kind];
  const chance = roll(1_000);
  const items: LootId[] = [];
  let coins = 0;
  if (chance >= 995) items.push(pool.jackpot);
  else if (chance >= 970) items.push(pool.rare);
  else if (chance >= 850) items.push(pick(pool.uncommon, roll));
  else if (chance >= 400) items.push(pick(pool.common, roll));
  else if (chance >= 100) coins = 5 + roll(6);

  if (chance >= 400 && action.kind === "scavenge" && inventory.gear["prop-magnet"] !== undefined && roll(5) === 0) {
    const backlot = searchPools.scavenge;
    items.push(roll(5) === 0 ? backlot.uncommon[0] : pick(backlot.common, roll));
  }

  return addFinds({
    ...inventory,
    nextSearch: {
      ...inventory.nextSearch,
      [action.kind]: new Date(requestedAt.getTime() + searchCooldownSeconds * 1_000),
    },
  }, items, coins, chance >= 995);
}

function addFinds(inventory: Inventory, items: LootId[], coins: number, jackpot: boolean, openedCase?: CaseId): InventoryChange {
  const loot = { ...inventory.loot };
  const known = new Set(inventory.discoveries);
  const discoveries: LootId[] = [];
  for (const item of items) {
    loot[item] = (loot[item] ?? 0) + 1;
    if (!known.has(item)) discoveries.push(item);
    known.add(item);
  }
  return {
    result: { status: "found", items, discoveries, coins, jackpot, ...(openedCase ? { openedCase } : {}) },
    inventory: { ...inventory, loot, discoveries: [...known] },
    balanceChange: coins,
  };
}

function sell(inventory: Inventory, order: Partial<Record<LootId, number>>): InventoryChange {
  const loot = { ...inventory.loot };
  let amount = 0;
  let quantity = 0;
  for (const [id, count] of Object.entries(order)) {
    if (!isLootId(id) || count <= 0) continue;
    const remaining = (loot[id] ?? 0) - count;
    if (remaining === 0) delete loot[id];
    else loot[id] = remaining;
    quantity += count;
    amount += count * lootCatalog[id].value;
  }
  if (!quantity) return { result: { status: "noDuplicates" } };
  return {
    result: { status: "sold", quantity, amount },
    inventory: { ...inventory, loot },
    balanceChange: amount,
  };
}

export function applyInventoryAction(
  inventory: Inventory,
  balance: number,
  action: InventoryAction,
  requestedAt: Date,
  roll: Roll = randomInt,
): InventoryChange {
  switch (action.kind) {
    case "scavenge":
    case "dive":
      return search(inventory, action, requestedAt, roll);
    case "open": {
      let { caseId } = action;
      if (!caseId) {
        const owned = Object.keys(casePools).filter(isCaseId).filter((id) => (inventory.loot[id] ?? 0) > 0);
        if (owned.length > 1) return { result: { status: "chooseCase" } };
        [caseId] = owned;
        if (!caseId) return { result: { status: "noCases" } };
      }
      const count = inventory.loot[caseId] ?? 0;
      if (count < 1) return { result: { status: "notEnoughLoot" } };
      const pool = casePools[caseId];
      const chance = roll(100);
      const item = chance < 70 ? pick(pool.common, roll) : chance < 97 ? pick(pool.uncommon, roll) : pool.rare;
      const loot = { ...inventory.loot };
      if (count === 1) delete loot[caseId];
      else loot[caseId] = count - 1;
      return addFinds({ ...inventory, loot }, [item], 0, false, caseId);
    }
    case "buy": {
      if (inventory.gear[action.gearId] !== undefined) return { result: { status: "alreadyOwned" } };
      const { price } = gearCatalog[action.gearId];
      if (balance < price) return { result: { status: "notEnoughCoins" } };
      return {
        result: { status: "bought", gearId: action.gearId, price },
        inventory: { ...inventory, gear: { ...inventory.gear, [action.gearId]: price } },
        balanceChange: -price,
      };
    }
    case "sell": {
      const { itemId, quantity } = action;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || (inventory.loot[itemId] ?? 0) < quantity) {
        return { result: { status: "notEnoughLoot" } };
      }
      return sell(inventory, { [itemId]: quantity });
    }
    case "sellDuplicates": {
      const order: Partial<Record<LootId, number>> = {};
      for (const [id, quantity] of Object.entries(inventory.loot)) {
        if (isLootId(id) && quantity > 1) order[id] = quantity - 1;
      }
      return sell(inventory, order);
    }
  }
}
