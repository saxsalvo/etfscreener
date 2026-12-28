import test from "node:test";
import assert from "node:assert/strict";
import { prepareSeries, shiftMonth } from "./strong-buy-backtest.mjs";
import { additionalFeatures, chooseResearchHypothesis, compareRows, NEW_HYPOTHESES } from "./strong-buy-research.mjs";

test("additional features use only prices before the decision month", () => {
  const quotes = [];
  for (let i = 0; i < 270; i++) {
    quotes.push({ date: new Date(Date.UTC(2019, 0, 1 + i)).toISOString().slice(0, 10), adjclose: 100 + i });
  }
  const original = prepareSeries("TEST", "EUR", quotes, [], "2020-01-01");
  const modified = prepareSeries("TEST", "EUR", quotes.map((point) => point.date >= "2019-09-01"
    ? { ...point, adjclose: point.adjclose * 3 } : point), [], "2020-01-01");
  const features = additionalFeatures(original, "2019-09");
  assert.deepEqual(features, additionalFeatures(modified, "2019-09"));
  assert.equal(features.positiveDays60, 1);
  assert.equal(features.drawdown200, 0);
  assert.ok(features.reversal20 < 0);
  assert.throws(() => additionalFeatures(original, "2019-02"), /storico non valido/);
});

test("hypothesis selection cannot use later retrospective outcomes", () => {
  const positive = Array.from({ length: 5 }, (_, i) => ({ ticker: `P${i}` }));
  const negative = Array.from({ length: 5 }, (_, i) => ({ ticker: `N${i}` }));
  const rankings = Object.fromEntries(NEW_HYPOTHESES.map(({ id }, index) => [id, index < 3 ? positive : negative]));
  const outcomes = Object.fromEntries([...positive, ...negative].map(({ ticker }) =>
    [ticker, { netEur: ticker.startsWith("P") ? 0.02 : -0.02 }]));
  const scenarios = [];
  for (let month = "2009-01"; month <= "2022-12"; month = shiftMonth(month, 1)) {
    scenarios.push({ month, rankings, outcomes });
  }
  const selected = chooseResearchHypothesis(scenarios);
  assert.equal(selected.validation.length, 3);
  assert.deepEqual(chooseResearchHypothesis([...scenarios, { month: "2023-01", rankings, outcomes: {} }]), selected);
});

test("paired comparison checks month alignment and reports yearly sensitivity", () => {
  const rows = [
    { month: "2023-01", success: 0.8, portfolioReturn: 0.02 },
    { month: "2024-01", success: 0.4, portfolioReturn: -0.01 },
  ];
  const baseline = [
    { month: "2023-01", success: 0.6, portfolioReturn: 0.01 },
    { month: "2024-01", success: 0.6, portfolioReturn: 0.01 },
  ];
  const result = compareRows(rows, baseline);
  assert.ok(Math.abs(result.successDifference) < 1e-12);
  assert.ok(Math.abs(result.byYear[0].successDifferenceWithoutYear + 0.2) < 1e-12);
  assert.throws(() => compareRows(rows, baseline.slice(1)), /non allineati/);
  assert.throws(() => compareRows(rows, [...baseline].reverse()), /non allineati/);
});
