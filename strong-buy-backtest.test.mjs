import test from "node:test";
import assert from "node:assert/strict";
import { buildScenario, chooseHypotheses, evaluateScenario, featuresFor, HYPOTHESES, prepareSeries, provisionalRanking, rankCandidates, ROUND_TRIP_COST, shiftMonth } from "./strong-buy-backtest.mjs";

function data(ticker, index, changeFrom = null, asOf = "2018-01-01") {
  const quotes = [];
  let price = 100;
  for (let time = Date.UTC(2000, 0, 1); time < Date.UTC(2018, 0, 1); time += 86400000) {
    const date = new Date(time);
    if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
    const key = date.toISOString().slice(0, 10);
    price *= 1 + 0.0001 + Math.sin(time / 86400000 + index) * 0.002;
    quotes.push({ date: key, adjclose: changeFrom && key >= changeFrom ? price * 3 : price });
  }
  return prepareSeries(ticker, "EUR", quotes, [], asOf);
}

test("features depend only on data before the target month", () => {
  const earlier = data("SPY", 1);
  const changedFuture = data("SPY", 1, "2015-04-01");
  assert.deepEqual(featuresFor(earlier, "2015-04"), featuresFor(changedFuture, "2015-04"));
});

test("a missing future outcome never changes selection or causes replacement", () => {
  const items = Array.from({ length: 12 }, (_, index) => data(`ETF${index}`, index));
  const complete = buildScenario(items, "2015-04");
  assert.equal(complete.reason, undefined);
  const selected = complete.rankings[HYPOTHESES[0].id][0].ticker;
  const missing = items.map((item) => item.ticker === selected
    ? { ...item, months: new Map([...item.months].filter(([month]) => month !== "2015-04")) } : item);
  const result = buildScenario(missing, "2015-04");
  assert.equal(result.reason, "missing_future_outcomes");
  assert.ok(result.unavailable.includes(selected));
  assert.deepEqual(result.rankings, complete.rankings);
  assert.throws(() => evaluateScenario(result, HYPOTHESES[0].id), /non valutabile/);
});

test("net outcomes subtract the declared round-trip cost", () => {
  const items = Array.from({ length: 12 }, (_, index) => data(`ETF${index}`, index)).map((item) => {
    const months = new Map(item.months);
    const prices = months.get("2015-04");
    months.set("2015-04", prices.map((point, index) => ({ ...point, value: 100 + 2 * index / (prices.length - 1) })));
    return { ...item, months };
  });
  const net = 1.02 * (1 - ROUND_TRIP_COST) - 1;
  const scenario = buildScenario(items, "2015-04");
  const result = evaluateScenario(scenario, HYPOTHESES[0].id);
  assert.ok(Math.abs(result.portfolioReturn - net) < 1e-12);
  assert.equal(result.success, 1);
});

test("low volatility and momentum order candidates in their intended directions", () => {
  const candidates = [
    { ticker: "A", lowVol: -0.02, momentum12: 0.3 },
    { ticker: "B", lowVol: -0.01, momentum12: 0.1 },
  ];
  assert.equal(rankCandidates(candidates, HYPOTHESES.find(({ id }) => id === "bassa-volatilita"))[0].ticker, "B");
  assert.equal(rankCandidates(candidates, HYPOTHESES.find(({ id }) => id === "momentum-12-1"))[0].ticker, "A");
});

test("provisional ranking uses fresh past-only archives and is unavailable for stale data", () => {
  const series = Array.from({ length: 12 }, (_, index) => ({
    ...data(`ETF${index}`, index, null, "2017-12-28"), archive: { fetchedAt: "2017-12-28T12:00:00Z" },
  }));
  const result = provisionalRanking(series, "2017-12-28", "bassa-volatilita");
  assert.equal(result.targetMonth, "2018-01");
  assert.equal(result.ranking.length, 5);
  assert.ok(result.ranking.every((item) => item.lastPriceDate < result.asOf));
  const stale = series.map((item) => ({ ...item, archive: { fetchedAt: "2017-12-01T12:00:00Z" } }));
  assert.equal(provisionalRanking(stale, "2017-12-28", "bassa-volatilita").ranking.length, 0);
  assert.throws(() => provisionalRanking([data("FUTURE", 0)], "2017-12-28", "bassa-volatilita", true), /prezzi futuri/);
});

test("model choice is unchanged by later verification outcomes", () => {
  const tickers = Array.from({ length: 5 }, (_, i) => ({ ticker: `ETF${i}` }));
  const rankings = Object.fromEntries(HYPOTHESES.map(({ id }) => [id, tickers]));
  const outcomes = Object.fromEntries(tickers.map(({ ticker }) => [ticker, { netEur: 0.02 }]));
  const scenarios = [];
  for (let month = "2009-01"; month <= "2022-12"; month = shiftMonth(month, 1)) scenarios.push({ month, rankings, outcomes });
  const before = chooseHypotheses(scenarios);
  const after = chooseHypotheses([...scenarios, { month: "2023-01", rankings, outcomes: {} }]);
  assert.deepEqual(after, before);
});
