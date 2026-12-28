import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_KEYS, createLocalBackup, parseLocalBackup, restoreLocalBackup } from "./local-backup.js";
import { createMarketRankingRegistration, MARKET_RANKING_KEY } from "./market-ranking-registry.js";

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test("local backup round-trips saved data and rejects invalid imports before writing", () => {
  const original = storage({ etf_watchlist_v1: '["SPY"]', etf_watchlist_notes: '{"SPY":"nota"}' });
  const backup = createLocalBackup(original);
  const target = storage({ "portfolio-positions-draft-v1": "old" });
  restoreLocalBackup(target, parseLocalBackup(JSON.stringify(backup)));
  assert.equal(target.getItem("etf_watchlist_notes"), '{"SPY":"nota"}');
  assert.equal(target.getItem("portfolio-positions-draft-v1"), null);
  const invalid = structuredClone(backup);
  invalid.entries.etf_watchlist_v1 = '[42]';
  assert.throws(() => restoreLocalBackup(target, invalid), /Watchlist/);
  assert.equal(target.getItem("etf_watchlist_v1"), '["SPY"]');
  assert.throws(() => parseLocalBackup(JSON.stringify({ version: 1, entries: {} })), /Formato/);
});

test("a failed restore attempts to recover every previous value", () => {
  const target = storage({ etf_watchlist_v1: '["SPY"]', etf_watchlist_notes: '{"SPY":"old"}' });
  const backup = createLocalBackup(storage({ etf_watchlist_v1: '["QQQ"]', etf_watchlist_notes: '{"QQQ":"new"}' }));
  const set = target.setItem;
  let failed = false;
  target.setItem = (key, value) => {
    if (key === "etf_watchlist_notes" && !failed) { failed = true; throw new Error("quota"); }
    set(key, value);
  };
  assert.throws(() => restoreLocalBackup(target, backup), /dati precedenti recuperati/);
  assert.equal(target.getItem(BACKUP_KEYS[0]), '["SPY"]');
  assert.equal(target.getItem(BACKUP_KEYS[1]), '{"SPY":"old"}');
});

test("backup preserves an older registration for a symbol no longer in the catalog", () => {
  const registered = [{ ticker: "SGLN", startDate: "2025-01-02", endDate: "2025-01-06", registeredAt: "2024-12-01T00:00:00Z" }];
  const backup = createLocalBackup(storage({ "seasonality-registrations-v1": JSON.stringify(registered) }));
  assert.deepEqual(JSON.parse(parseLocalBackup(JSON.stringify(backup)).entries["seasonality-registrations-v1"]), registered);
});

test("legacy backups restore without deleting the newer ranking registry", () => {
  const backup = createLocalBackup(storage({ etf_watchlist_v1: '["SPY"]' }));
  delete backup.entries[MARKET_RANKING_KEY];
  const target = storage({ [MARKET_RANKING_KEY]: "[]" });
  restoreLocalBackup(target, parseLocalBackup(JSON.stringify(backup)));
  assert.equal(target.getItem(MARKET_RANKING_KEY), "[]");
  assert.equal(target.getItem("etf_watchlist_v1"), '["SPY"]');
});

test("backup round-trips the ranking registry and rejects malformed entries", () => {
  const record = createMarketRankingRegistration({
    ranked: [{ row: { ticker: "SPY" }, score: 60, context: { scores: { relative: 70, trend: 50, risk: 50 } } }],
    excluded: [],
  }, ["SPY"], "watchlist", "2026-01-01T12:00:00.000Z");
  const backup = createLocalBackup(storage({ [MARKET_RANKING_KEY]: JSON.stringify([record]) }));
  const target = storage();
  restoreLocalBackup(target, backup);
  assert.deepEqual(JSON.parse(target.getItem(MARKET_RANKING_KEY)), [record]);
  backup.entries[MARKET_RANKING_KEY] = JSON.stringify([{ ...record, ranked: [{ ...record.ranked[0], score: 999 }] }]);
  assert.throws(() => restoreLocalBackup(target, backup), /Classifica registrata non valida/);
  assert.deepEqual(JSON.parse(target.getItem(MARKET_RANKING_KEY)), [record]);
});
