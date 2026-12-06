import assert from "node:assert/strict";
import test from "node:test";
import { MongoServerError, type Collection } from "mongodb";
import { createMongoInventoryStore } from "../src/modules/economy/database/mongo-inventory-store.js";
import { applyInventoryAction, emptyInventory, getCollectionProgress, getInventoryValue } from "../src/modules/economy/models/inventory.js";
import { collectionSets, lootCatalog } from "../src/modules/economy/models/loot-catalog.js";
import type { Inventory, InventoryAction } from "../src/modules/economy/models/inventory.js";
import type { WalletDocument } from "../src/modules/economy/models/wallet.js";

const scavenge = { kind: "scavenge" } as const;
const dive = { kind: "dive", deep: false } as const;

function change(inventory: Inventory, balance: number, action: InventoryAction, now: Date, ...rolls: number[]) {
  const result = applyInventoryAction(inventory, balance, action, now, (bound) => {
    const value = rolls.shift();
    assert.ok(value !== undefined && value >= 0 && value < bound);
    return value;
  });
  assert.ok("inventory" in result, `Expected success, got ${result.result.status}`);
  return result;
}

test("search odds cover the stated boundaries and the two locations have different drops", () => {
  const now = new Date();
  const expected = [
    { roll: 0, coins: 0, items: [], jackpot: false },
    { roll: 99, coins: 0, items: [], jackpot: false },
    { roll: 100, coins: 5, items: [], jackpot: false },
    { roll: 399, coins: 5, items: [], jackpot: false },
    { roll: 400, coins: 0, items: ["ticket-stub"], jackpot: false },
    { roll: 849, coins: 0, items: ["ticket-stub"], jackpot: false },
    { roll: 850, coins: 0, items: ["stunt-mask"], jackpot: false },
    { roll: 969, coins: 0, items: ["stunt-mask"], jackpot: false },
    { roll: 970, coins: 0, items: ["signed-clapperboard"], jackpot: false },
    { roll: 994, coins: 0, items: ["signed-clapperboard"], jackpot: false },
    { roll: 995, coins: 0, items: ["golden-film-reel"], jackpot: true },
    { roll: 999, coins: 0, items: ["golden-film-reel"], jackpot: true },
  ];
  for (const { roll, coins, items, jackpot } of expected) {
    const { result } = change(emptyInventory, 0, scavenge, now, roll, 0);
    assert.deepEqual(result, { status: "found", coins, items, discoveries: items, jackpot });
  }
  assert.deepEqual(change(emptyInventory, 0, dive, now, 995).result, {
    status: "found", coins: 0, items: ["lost-premiere-trophy"], discoveries: ["lost-premiere-trophy"], jackpot: true,
  });
});

test("gear adds loot and unlocks a different pool while both dive modes share a cooldown", () => {
  const now = new Date();
  const deep = { kind: "dive", deep: true } as const;
  assert.deepEqual(applyInventoryAction(emptyInventory, 0, deep, now).result, { status: "gearRequired" });
  // Gear acquired before the price change keeps its original purchase value.
  const equipped: Inventory = { ...emptyInventory, gear: { "prop-magnet": 2_000, "dive-lantern": 4_000 } };
  assert.equal(getInventoryValue(equipped), 6_000);

  const backlot = change(equipped, 0, scavenge, now, 400, 0, 0, 1, 0);
  assert.equal(backlot.inventory.loot["ticket-stub"], 2);
  assert.deepEqual(backlot.inventory.discoveries, ["ticket-stub"]);
  const readyAt = new Date(now.getTime() + 30_000);
  const justBefore = new Date(readyAt.getTime() - 1);
  assert.deepEqual(applyInventoryAction(backlot.inventory, 0, scavenge, justBefore).result, {
    status: "cooldown", nextAt: readyAt,
  });
  change(backlot.inventory, 0, scavenge, readyAt, 0);
  const deepDive = change(backlot.inventory, 0, deep, now, 995);
  assert.equal(deepDive.inventory.loot["black-pearl-camera"], 1);
  assert.deepEqual(applyInventoryAction(deepDive.inventory, 0, dive, justBefore).result, {
    status: "cooldown", nextAt: readyAt,
  });
  change(deepDive.inventory, 0, dive, readyAt, 0);
});

test("buying gear and selling duplicates preserve net worth and selling keeps discoveries", () => {
  const now = new Date();
  const backlot = collectionSets[0];
  const start: Inventory = {
    ...emptyInventory,
    loot: { "ticket-stub": 3, "brass-key": 1, "golden-film-reel": 1 },
    discoveries: [...backlot.items, "brass-key"],
  };
  const initialBalance = 5_000;
  const initialWorth = initialBalance + getInventoryValue(start);
  const purchase = { kind: "buy", gearId: "prop-magnet" } as const;
  assert.equal(applyInventoryAction(start, 499, purchase, now).result.status, "notEnoughCoins");
  const bought = change(start, initialBalance, purchase, now);
  assert.equal(bought.balanceChange, -500);
  assert.equal(bought.inventory.gear["prop-magnet"], 500);
  const lantern = change(start, 500, { kind: "buy", gearId: "dive-lantern" }, now);
  assert.equal(lantern.balanceChange, -500);
  assert.equal(lantern.inventory.gear["dive-lantern"], 500);
  const remaining = initialBalance + bought.balanceChange;
  assert.equal(remaining + getInventoryValue(bought.inventory), initialWorth);
  assert.equal(applyInventoryAction(bought.inventory, remaining, purchase, now).result.status, "alreadyOwned");

  const sold = change(bought.inventory, remaining, { kind: "sellDuplicates" }, now);
  assert.deepEqual(sold.result, { status: "sold", quantity: 2, amount: 2 * lootCatalog["ticket-stub"].value });
  assert.equal(sold.inventory.loot["ticket-stub"], 1);
  assert.equal(remaining + sold.balanceChange + getInventoryValue(sold.inventory), initialWorth);
  const soldJackpot = change(sold.inventory, remaining, { kind: "sell", itemId: "golden-film-reel", quantity: 1 }, now);
  assert.equal(soldJackpot.inventory.loot["golden-film-reel"], undefined);
  assert.ok(getCollectionProgress(soldJackpot.inventory)[0]?.completed);
});

test("opened cases are consumed and can award a discovery from their own loot pool", () => {
  const now = new Date();
  const inventory: Inventory = { ...emptyInventory, loot: { "backlot-case": 1, "dive-case": 1 } };
  assert.deepEqual(applyInventoryAction(inventory, 0, { kind: "open" }, now).result, { status: "chooseCase" });
  const opened = change(inventory, 0, { kind: "open", caseId: "backlot-case" }, now, 70, 1);
  assert.equal(opened.inventory.loot["backlot-case"], undefined);
  assert.equal(opened.inventory.loot["projection-tag"], 1);
  const diveCase = change(opened.inventory, 0, { kind: "open" }, now, 70, 1);
  assert.equal(diveCase.inventory.loot["dive-case"], undefined);
  assert.equal(diveCase.inventory.loot["coral-ticket"], 1);
});

test("an inventory revision conflict cannot double-consume a case or lose a concurrent balance credit", async () => {
  let wallet: WalletDocument = {
    _id: "user", userId: "user", balance: 5_000,
    inventory: { ...emptyInventory, loot: { "backlot-case": 2 }, revision: 1, receipts: [] },
  };
  let updateCount = 0;
  const collection = {
    async findOne() { return structuredClone(wallet); },
    async updateOne(
      filter: { "inventory.revision": number; balance?: { $gte: number } },
      update: { $inc: { balance: number }; $set: { inventory: WalletDocument["inventory"] } },
    ) {
      if (wallet.inventory?.revision !== filter["inventory.revision"]) return { matchedCount: 0 };
      if (filter.balance && wallet.balance < filter.balance.$gte) return { matchedCount: 0 };
      if (updateCount++ === 0) wallet.balance += 1_000;
      wallet.inventory = structuredClone(update.$set.inventory);
      wallet.balance += update.$inc.balance;
      return { matchedCount: 1 };
    },
  };
  const store = createMongoInventoryStore(collection as unknown as Collection<WalletDocument>);
  const now = new Date();
  const opened = await Promise.all([
    store.apply("user", "open", now, { kind: "open" }),
    store.apply("user", "open", now, { kind: "open" }),
  ]);
  assert.equal(opened[0]?.status, "found");
  assert.deepEqual(opened[0], opened[1]);
  assert.equal(wallet.inventory?.loot["backlot-case"], 1);
  assert.equal(updateCount, 1);

  const bought = await Promise.all([
    store.apply("user", "purchase-1", now, { kind: "buy", gearId: "prop-magnet" }),
    store.apply("user", "purchase-2", now, { kind: "buy", gearId: "prop-magnet" }),
  ]);
  assert.deepEqual(bought.map(({ status }) => status).sort(), ["alreadyOwned", "bought"]);
  assert.equal(wallet.balance, 5_500);
  assert.equal(updateCount, 2);
});

test("simultaneous first searches can share a new wallet without losing either cooldown", async () => {
  let wallet: WalletDocument | undefined;
  const collection = {
    async findOne() { return wallet ? structuredClone(wallet) : null; },
    async insertOne(document: WalletDocument) {
      assert.equal(document._id, "user");
      if (wallet) throw new MongoServerError({ message: "duplicate wallet", code: 11000 });
      wallet = structuredClone(document);
    },
    async updateOne(
      filter: { "inventory.revision": number },
      update: { $inc: { balance: number }; $set: { inventory: WalletDocument["inventory"] } },
    ) {
      assert.ok(wallet?.inventory);
      assert.equal(wallet.inventory.revision, filter["inventory.revision"]);
      wallet.inventory = structuredClone(update.$set.inventory);
      wallet.balance += update.$inc.balance;
      return { matchedCount: 1 };
    },
  };
  const store = createMongoInventoryStore(collection as unknown as Collection<WalletDocument>);
  const now = new Date();
  const results = await Promise.all([
    store.apply("user", "search-1", now, scavenge),
    store.apply("user", "search-2", now, dive),
  ]);
  assert.deepEqual(results.map(({ status }) => status), ["found", "found"]);
  assert.deepEqual(wallet?.inventory?.nextSearch, {
    scavenge: new Date(now.getTime() + 30_000),
    dive: new Date(now.getTime() + 30_000),
  });
});
