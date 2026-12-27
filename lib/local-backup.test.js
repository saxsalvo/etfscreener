import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_KEYS, createLocalBackup, parseLocalBackup, restoreLocalBackup } from "./local-backup.js";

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
