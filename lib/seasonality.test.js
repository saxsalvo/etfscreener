import test from "node:test";
import assert from "node:assert/strict";
import { buildSeasonality } from "./seasonality.js";

test("monthly statistics include median and the worst sample year without a benchmark", () => {
  const year = new Date().getUTCFullYear();
  const quotes = [
    { date: new Date(Date.UTC(year - 2, 0, 2)), close: 100, adjclose: 100 },
    { date: new Date(Date.UTC(year - 2, 0, 31)), close: 80, adjclose: 80 },
    { date: new Date(Date.UTC(year - 1, 0, 2)), close: 100, adjclose: 100 },
    { date: new Date(Date.UTC(year - 1, 0, 31)), close: 110, adjclose: 110 },
  ];
  const result = buildSeasonality(quotes, [5], []);
  const january = result.monthly[5][0];
  assert.equal(january.samples, 2);
  assert.ok(Math.abs(january.median + 5) < 1e-10);
  assert.equal(january.worstYear, year - 2);
  assert.equal(result.benchmark.regime, null);
});

test("seasonality uses adjusted closes and rejects missing adjusted prices", () => {
  const year = new Date().getUTCFullYear() - 1;
  const quotes = [
    { date: new Date(Date.UTC(year, 0, 2)), close: 100, adjclose: 90 },
    { date: new Date(Date.UTC(year, 0, 31)), close: 100, adjclose: 99 },
  ];
  assert.ok(Math.abs(buildSeasonality(quotes, [5]).monthly[5][0].avg - 10) < 1e-10);
  assert.throws(() => buildSeasonality([quotes[0], { ...quotes[1], adjclose: null }], [5]), /rettificate mancanti/);
});
