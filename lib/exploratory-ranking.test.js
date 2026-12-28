import test from "node:test";
import assert from "node:assert/strict";
import { exploratoryRanking } from "./exploratory-ranking.js";
import { EXPLORATORY_WEIGHTS, featuresFor, prepareSeries, rankCandidates, TICKERS } from "./strong-buy-features.js";

function history(ticker, index) {
  const prices = [];
  let value = 100;
  for (let time = Date.UTC(2008, 0, 1); time < Date.UTC(2018, 1, 1); time += 86400000) {
    const date = new Date(time);
    if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
    value *= Math.exp(0.0001 * (index + 1) + Math.sin(time / 86400000 + index) * 0.001 * (index + 1));
    prices.push({ date: date.toISOString().slice(0, 10), adjustedPrice: value });
  }
  return { ticker, name: `Fund ${ticker}`, currency: "EUR", prices, archive: { id: index + 1, fetchedAt: "2018-01-15T12:00:00Z" } };
}

const histories = TICKERS.slice(0, 12).map(history);

test("ranking matches the backtest features and percentile weighting before the month", () => {
  const result = exploratoryRanking(histories, [], "2018-01-15", "current");
  assert.equal(result.eligible, 12);
  assert.equal(result.ranked.length, 12);
  assert.equal(result.excluded.length, TICKERS.length - 12);
  const candidates = histories.map((item) => featuresFor(prepareSeries(item.ticker, item.currency,
    item.prices.map((point) => ({ date: point.date, adjclose: point.adjustedPrice })), [], "2018-01-15"), "2018-01"));
  const past = histories[0].prices.filter((point) => point.date < "2018-01-01");
  const daily = past.slice(-61).slice(1).map((point, index) => Math.log(point.adjustedPrice / past[past.length - 61 + index].adjustedPrice));
  const average = daily.reduce((sum, value) => sum + value, 0) / daily.length;
  const volatility = Math.sqrt(daily.reduce((sum, value) => sum + (value - average) ** 2, 0) / daily.length);
  const p2 = past.filter((point) => point.date.startsWith("2017-11")).at(-1).adjustedPrice;
  const p13 = past.filter((point) => point.date.startsWith("2016-12")).at(-1).adjustedPrice;
  assert.ok(Math.abs(candidates[0].lowVol + volatility) < 1e-12);
  assert.ok(Math.abs(candidates[0].momentum12 - (p2 / p13 - 1)) < 1e-12);
  const expected = rankCandidates(candidates, { weights: EXPLORATORY_WEIGHTS });
  assert.deepEqual(result.ranked.map(({ ticker, score }) => ({ ticker, score })), expected);
  for (const row of result.ranked) {
    assert.ok(Math.abs(row.score - (0.75 * row.volatilityPercentile + 0.25 * row.momentumPercentile)) < 1e-12);
    assert.ok(row.lastPriceDate < "2018-01-01");
  }
  const altered = histories.map((item) => ({ ...item, prices: item.prices.map((point) =>
    point.date >= "2018-01-01" ? { ...point, adjustedPrice: point.adjustedPrice * 3 } : point) }));
  assert.deepEqual(exploratoryRanking(altered, [], "2018-01-15", "current").ranked, result.ranked);
});

test("missing adjustments and stale archives are reported and prevent an undersized ranking", () => {
  const missing = histories.map((item, index) => index ? item : {
    ...item, prices: item.prices.map((point) => point.date === "2017-12-01" ? { ...point, adjustedPrice: null } : point),
  });
  const result = exploratoryRanking(missing, [], "2018-01-15", "current");
  assert.equal(result.eligible, 11);
  assert.equal(result.ranked.length, 0);
  assert.match(result.excluded.find((item) => item.ticker === histories[0].ticker).detail, /insufficiente/);
  const stale = histories.map((item) => ({ ...item, archive: { ...item.archive, fetchedAt: "2018-01-01T00:00:00Z" } }));
  const old = exploratoryRanking(stale, [], "2018-01-15", "current");
  assert.equal(old.eligible, 0);
  assert.match(old.excluded.find((item) => item.ticker === histories[0].ticker).detail, /aggiornato/);
});

test("next-month ordering is unavailable too early and uses only available past prices", () => {
  const early = exploratoryRanking(histories, [], "2018-01-15", "next");
  assert.equal(early.targetMonth, "2018-02");
  assert.equal(early.ranked.length, 0);
  const refreshed = histories.map((item) => ({ ...item, archive: { ...item.archive, fetchedAt: "2018-01-30T00:00:00Z" } }));
  const late = exploratoryRanking(refreshed, [], "2018-01-30", "next");
  assert.equal(late.ranked.length, 12);
  assert.ok(late.ranked.every((row) => row.lastPriceDate < "2018-01-30"));
});
