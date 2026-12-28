import test from "node:test";
import assert from "node:assert/strict";
import { clearCachedQuotes, readCachedQuotes, saveCachedQuotes } from "./quote-cache.js";

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test("reuses fresh rows and requests only missing, failed or expired tickers", () => {
  const store = storage();
  const now = Date.parse("2026-01-01T12:00:00Z");
  const fresh = { ticker: "SPY", ok: true, fetchedAt: new Date(now - 1000).toISOString(), price: 100 };
  saveCachedQuotes(store, [
    fresh,
    { ticker: "VT", ok: true, fetchedAt: new Date(now - 600001).toISOString() },
    { ticker: "BND", ok: false },
  ]);
  const tickers = ["SPY", "VT", "BND", "GLD"];
  const cached = readCachedQuotes(store, tickers, now);
  assert.deepEqual([...cached.values()], [fresh]);
  assert.deepEqual(tickers.filter((ticker) => !cached.has(ticker)), ["VT", "BND", "GLD"]);
});

test("updates and invalidates individual cached rows without disturbing other tickers", () => {
  const store = storage();
  const now = Date.parse("2026-01-01T12:00:00Z");
  const row = (ticker, price) => ({ ticker, ok: true, fetchedAt: new Date(now).toISOString(), price });
  saveCachedQuotes(store, [row("SPY", 1), row("VT", 2)]);
  saveCachedQuotes(store, [row("SPY", 3)]);
  assert.equal(readCachedQuotes(store, ["SPY", "VT"], now).get("SPY").price, 3);
  saveCachedQuotes(store, [{ ticker: "SPY", ok: false }]);
  assert.deepEqual([...readCachedQuotes(store, ["SPY", "VT"], now).keys()], ["VT"]);
  clearCachedQuotes(store, ["VT"]);
  assert.equal(readCachedQuotes(store, ["VT"], now).size, 0);
});

test("discards malformed and future-dated entries and propagates storage failures", () => {
  const store = storage();
  const now = Date.parse("2026-01-01T12:00:00Z");
  store.setItem("etf_quote_v1:SPY", "{");
  saveCachedQuotes(store, [{ ticker: "VT", ok: true, fetchedAt: new Date(now + 1000).toISOString() }]);
  assert.equal(readCachedQuotes(store, ["SPY", "VT"], now).size, 0);
  assert.throws(() => readCachedQuotes({ getItem() { throw new Error("blocked"); } }, ["SPY"]), /blocked/);
});
