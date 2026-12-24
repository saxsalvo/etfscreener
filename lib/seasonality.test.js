import test from "node:test";
import assert from "node:assert/strict";
import { buildSeasonality } from "./seasonality.js";

test("monthly statistics include median and the worst sample year without a benchmark", () => {
  const year = new Date().getUTCFullYear();
  const quotes = [
    { date: new Date(Date.UTC(year - 2, 0, 2)), close: 100 },
    { date: new Date(Date.UTC(year - 2, 0, 31)), close: 80 },
    { date: new Date(Date.UTC(year - 1, 0, 2)), close: 100 },
    { date: new Date(Date.UTC(year - 1, 0, 31)), close: 110 },
  ];
  const result = buildSeasonality(quotes, [5], []);
  const january = result.monthly[5][0];
  assert.equal(january.samples, 2);
  assert.ok(Math.abs(january.median + 5) < 1e-10);
  assert.equal(january.worstYear, year - 2);
  assert.equal(result.benchmark.regime, null);
});
