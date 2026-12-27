import test from "node:test";
import assert from "node:assert/strict";
import { screenerReturns } from "./screener-returns.js";

test("uses adjusted prices instead of close for return after a distribution", () => {
  const result = screenerReturns([
    { date: "2025-01-02", close: 100, adjclose: 95 },
    { date: "2026-01-02", close: 100, adjclose: 100 },
  ]);
  assert.ok(Math.abs(result.year1Return - (100 / 95 - 1) * 100) < 1e-10);
  assert.equal(result.dailyReturn, result.year1Return);
});

test("does not substitute close or another session for missing adjusted prices", () => {
  const result = screenerReturns([
    { date: "2025-01-02", close: 100, adjclose: null },
    { date: "2026-01-01", close: 100, adjclose: 99 },
    { date: "2026-01-02", close: 100, adjclose: 100 },
  ]);
  assert.equal(result.year1Return, null);
  assert.equal(result.missingAdjusted, 1);
  assert.equal(screenerReturns([{ date: "2026-01-01", adjclose: 100 }, { date: "2026-01-02", close: 101 }]).dailyReturn, null);
});

test("a session with no price does not turn a multi-session change into a daily return", () => {
  const result = screenerReturns([
    { date: "2026-01-01", close: 100, adjclose: 100 },
    { date: "2026-01-02", close: null, adjclose: null },
    { date: "2026-01-05", close: 110, adjclose: 110 },
  ]);
  assert.equal(result.dailyReturn, null);
  assert.equal(result.missingAdjusted, 1);
});
