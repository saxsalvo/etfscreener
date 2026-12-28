import test from "node:test";
import assert from "node:assert/strict";
import { marketComparison } from "./market-history.js";
import { getMarketOverview } from "./market-overview.js";

test("uses adjusted prices, a shared session and the exchange rate on each date", () => {
  const prices = [
    { date: "2025-12-30", price: 99, adjustedPrice: 100 },
    { date: "2026-01-30", price: 99, adjustedPrice: 110 },
    { date: "2026-02-02", price: 99, adjustedPrice: 120 },
  ];
  const rates = [{ date: "2025-12-30", rates: { USD: 1 } }, { date: "2026-01-30", rates: { USD: 1.1 } }, { date: "2026-02-02", rates: { USD: 1.2 } }];
  const result = marketComparison([{ ticker: "US", currency: "USD", prices }, { ticker: "EU", currency: "EUR", prices: prices.slice(0, 2) }], rates, "EUR");
  assert.equal(result.date, "2026-01-30");
  assert.ok(Math.abs(result.rows[0].monthReturn) < 1e-8);
  assert.ok(Math.abs(result.rows[1].monthReturn - 10) < 1e-8);
  const usd = marketComparison([{ ticker: "US", currency: "USD", prices }, { ticker: "EU", currency: "EUR", prices: prices.slice(0, 2) }], rates, "USD");
  assert.ok(Math.abs(usd.rows[0].monthReturn - 10) < 1e-8);
  assert.ok(Math.abs(usd.rows[1].monthReturn - 21) < 1e-8);
  assert.throws(() => marketComparison([{ ticker: "A", currency: "USD", prices }, { ticker: "B", currency: "EUR", prices }], [], "EUR"), /Cambio/);
  assert.throws(() => marketComparison([{ ticker: "A", currency: "USD", prices: prices.map(({ date, price }) => ({ date, price })) }, { ticker: "B", currency: "EUR", prices }], rates, "EUR"), /rettificati/);
});

test("ignores unused old and non-common prices without ECB rates while preserving period comparisons", () => {
  const day = 86400000;
  const dates = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * day).toISOString().slice(0, 10));
  const prices = (price) => dates.map((date, i) => ({ date, adjustedPrice: price(i) }));
  const recent = [
    { ticker: "VT", currency: "USD", prices: prices((i) => i < 390 ? 100 + i * 0.1 : 110 + (i - 390)) },
    { ticker: "BND", currency: "EUR", prices: prices((i) => 100 + i * 0.05) },
  ];
  const rates = dates.map((date) => ({ date, rates: { USD: 1 } }));
  const old = [
    { date: "1993-01-29", adjustedPrice: 40 },
    { date: "2001-01-02", adjustedPrice: 50 },
  ];
  const extended = recent.map((history, i) => ({
    ...history,
    prices: [...(i === 0 ? old : old.slice(1)), ...history.prices],
  }));
  const result = marketComparison(extended, rates, "EUR");
  assert.deepEqual(result, marketComparison(recent, rates, "EUR"));
  const rows = result.rows.map((row) => ({ ...row, ok: true }));
  assert.deepEqual(getMarketOverview(rows, "weekReturn").ranked.map((item) => item.ticker), ["VT", "BND"]);
  assert.deepEqual(getMarketOverview(rows, "monthReturn").ranked.map((item) => item.ticker), ["BND", "VT"]);
  assert.equal(result.rows[0].series.length, 366);
  assert.notEqual(result.rows[0].fromMa200, null);
});

test("still reports missing exchange rates needed by the chart and indicators", () => {
  const dates = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10));
  const prices = dates.map((date, i) => ({ date, adjustedPrice: 100 + i }));
  const rates = dates.filter((_, i) => i < 243 || i > 250).map((date) => ({ date, rates: { USD: 1 } }));
  assert.throws(() => marketComparison([
    { ticker: "VT", currency: "USD", prices },
    { ticker: "BND", currency: "EUR", prices },
  ], rates, "EUR"), /Cambio BCE USD non disponibile per 2025-09-08/);
});

test("includes older common sessions needed for the 200-session average", () => {
  const dates = Array.from({ length: 210 }, (_, i) => new Date(Date.UTC(2020, 0, 1 + i * 7)).toISOString().slice(0, 10));
  const prices = dates.map((date, i) => ({ date, adjustedPrice: 100 + i }));
  const histories = [
    { ticker: "VT", currency: "USD", prices },
    { ticker: "BND", currency: "EUR", prices },
  ];
  const rates = dates.map((date) => ({ date, rates: { USD: 1 } }));
  const result = marketComparison(histories, rates, "EUR");
  assert.equal(result.rows[0].fromMa200, (309 / ((110 + 309) / 2) - 1) * 100);
  assert.throws(() => marketComparison(histories, rates.filter((_, i) => i !== 20 && i !== 21), "EUR"), {
    message: `Cambio BCE USD non disponibile per ${dates[21]}`,
  });
});
