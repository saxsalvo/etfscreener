import test from "node:test";
import assert from "node:assert/strict";

import { compareToBenchmark, getMarketOverview, getWatchlistAlerts } from "./market-overview.js";

test("ranks only representative ETFs with comparable dates and valid returns", () => {
  const rows = [
    { ticker: "VT", ok: true, currency: "USD", lastDate: "2026-03-20", monthReturn: -3, weekReturn: 3 },
    { ticker: "BND", ok: true, currency: "USD", lastDate: "2026-03-20", monthReturn: -1, weekReturn: 1 },
    { ticker: "GLD", ok: true, currency: "USD", lastDate: "2026-03-19", monthReturn: 10 },
    { ticker: "DBC", ok: true, currency: "USD", lastDate: "2026-03-20", monthReturn: null },
    { ticker: "IEAC.MI", ok: true, currency: "EUR", lastDate: "2026-03-20", monthReturn: 30, weekReturn: 30 },
  ];
  const result = getMarketOverview(rows, "monthReturn");
  assert.deepEqual(result.ranked.map((asset) => asset.ticker), ["BND", "VT"]);
  assert.equal(result.assets.length, 8);
  assert.deepEqual(getMarketOverview(rows, "weekReturn").ranked.map((asset) => asset.ticker), ["VT", "BND"]);
  const euro = result.assets.find((asset) => asset.ticker === "IEAC.MI");
  assert.equal(compareToBenchmark(euro, result.benchmark, "monthReturn"), "currency");
  assert.equal(compareToBenchmark(result.assets.find((asset) => asset.ticker === "GLD"), result.benchmark, "monthReturn"), "date");
  assert.throws(() => getMarketOverview(rows, "unknown"));
});

test("does not produce a ranking without two dated comparable ETFs", () => {
  const rows = [
    { ticker: "VT", ok: true, lastDate: null, weekReturn: 1 },
    { ticker: "BND", ok: true, lastDate: "2026-03-20", weekReturn: 2 },
  ];
  assert.deepEqual(getMarketOverview(rows, "weekReturn").ranked, []);
});

test("alerts only on available watchlist rows and includes negative moves, zeros and missing data", () => {
  const rows = [
    { ticker: "VT", ok: true, dailyReturn: -5, ter: 1, lastDate: "2026-03-20" },
    { ticker: "BND", ok: true, dailyReturn: null, ter: null },
    { ticker: "GLD", ok: false },
    { ticker: "DBC", ok: true, dailyReturn: 9, ter: 2 },
  ];
  const result = getWatchlistAlerts(rows, ["VT", "BND", "GLD", "UNKNOWN"], { dailyMove: 5, maxTer: 1 });
  assert.deepEqual(result.alerts.map(({ ticker, type }) => [ticker, type]), [["VT", "dailyMove"], ["VT", "ter"]]);
  assert.deepEqual(result.unavailable, ["GLD", "UNKNOWN"]);
  assert.equal(getWatchlistAlerts([{ ticker: "A", ok: true, dailyReturn: 0, ter: 0 }], ["A"], { dailyMove: 1, maxTer: 1 }).alerts.length, 0);
});
