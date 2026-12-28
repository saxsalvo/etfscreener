import test from "node:test";
import assert from "node:assert/strict";
import { exploratoryRanking, prepareExploratoryHistory } from "./exploratory-ranking.js";
import { EXPLORATORY_WEIGHTS, featuresFor, percentileRanks, prepareSeries, rankCandidates, TICKERS } from "./strong-buy-features.js";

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
const prepare = (items, asOf = "2018-01-15") => items.map((item) => prepareExploratoryHistory(item, [], asOf));

test("ranking matches the backtest features and percentile weighting before the month", () => {
  const result = exploratoryRanking(prepare(histories), "2018-01-15", "current");
  assert.equal(result.eligible, 12);
  assert.equal(result.ranked.length, 12);
  assert.equal(result.excluded.length, 0);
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
  assert.deepEqual(exploratoryRanking(prepare(altered), "2018-01-15", "current").ranked, result.ranked);
});

test("missing adjustments and stale archives are reported without suppressing the remaining ranking", () => {
  const missing = histories.map((item, index) => index ? item : {
    ...item, prices: item.prices.map((point) => point.date === "2017-12-01" ? { ...point, adjustedPrice: null } : point),
  });
  const result = exploratoryRanking(prepare(missing), "2018-01-15", "current");
  assert.equal(result.eligible, 11);
  assert.equal(result.ranked.length, 11);
  assert.match(result.excluded.find((item) => item.ticker === histories[0].ticker).detail, /insufficiente/);
  const stale = { ...histories[0], archive: { ...histories[0].archive, fetchedAt: "2018-01-01T00:00:00Z" } };
  assert.throws(() => prepareExploratoryHistory(stale, [], "2018-01-15"), /aggiornato/);
});

test("next-month ordering is available mid-month without using future prices", () => {
  const early = exploratoryRanking(prepare(histories), "2018-01-15", "next");
  assert.equal(early.targetMonth, "2018-02");
  assert.equal(early.ranked.length, 12);
  assert.ok(early.ranked.every((row) => row.lastPriceDate < "2018-01-15"));
  const changedFuture = histories.map((item) => ({ ...item, prices: item.prices.map((point) =>
    point.date >= "2018-01-15" ? { ...point, adjustedPrice: point.adjustedPrice * 3 } : point) }));
  assert.deepEqual(exploratoryRanking(prepare(changedFuture), "2018-01-15", "next").ranked, early.ranked);
});

test("other catalog ETFs and shorter histories are ranked with two or more candidates", () => {
  const items = ["VOO", "IVV"].map((ticker, index) => {
    const item = history(ticker, index);
    return { ...item, prices: item.prices.filter((point) => point.date >= "2016-12-01") };
  });
  const result = exploratoryRanking(prepare(items), "2018-01-15", "next");
  assert.equal(result.ranked.length, 2);
  assert.deepEqual(new Set(result.ranked.map(({ ticker }) => ticker)), new Set(["VOO", "IVV"]));
  assert.equal(exploratoryRanking(prepare(items.slice(0, 1)), "2018-01-15", "next").ranked.length, 0);
});

test("percentile ties use their average rank", () => {
  const ranks = percentileRanks([{ ticker: "A", score: 1 }, { ticker: "B", score: 2 }, { ticker: "C", score: 2 }], "score");
  assert.equal(ranks.get("A"), 1 / 6);
  assert.equal(ranks.get("B"), 2 / 3);
  assert.equal(ranks.get("C"), 2 / 3);
});
