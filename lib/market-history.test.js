import test from "node:test";
import assert from "node:assert/strict";
import { marketComparison } from "./market-history.js";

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
