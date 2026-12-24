import test from "node:test";
import assert from "node:assert/strict";
import { evaluateResearchWindow, parseCalendarDate, prepareResearchHistory, searchResearchWindows } from "./seasonality-research.js";

function longHistory() {
  const prices = [];
  const benchmark = [];
  for (let year = 1997; year <= 2026; year += 1) {
    const entry = Date.UTC(year, 0, 5);
    prices.push({ date: new Date(entry), close: 100 }, { date: new Date(Date.UTC(year, 0, 15)), close: year % 2 ? 95 : 110 });
    for (let day = 199; day > 0; day -= 1) benchmark.push({ date: new Date(entry - day * 86400000), close: 100 });
    benchmark.push({ date: new Date(entry), close: year % 2 ? 90 : 110 });
  }
  return prepareResearchHistory(prices, benchmark, "2026-06-01");
}

test("compares all requested horizons and classifies each historical entry without future prices", () => {
  const result = evaluateResearchWindow(longHistory(), "2027-01-05", "2027-01-15");
  assert.equal(result.periods[10].available, 10);
  assert.equal(result.periods[30].available, 30);
  assert.equal(result.periods[30].bull.samples, 15);
  assert.equal(result.periods[30].bear.samples, 15);
  assert.equal(result.periods[30].bull.successRate, 100);
  assert.equal(result.periods[30].bear.successRate, 0);
  assert.equal(result.periods[30].median.toFixed(1), "2.5");
  assert.equal(result.score, 50);
  assert.equal(result.observations[0].year, 2026);
});

test("regime filtering uses entry-day SPY and requires at least five matching samples", () => {
  const history = longHistory();
  const bull = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { regime: "bull" });
  assert.equal(bull.periods[10].samples, 5);
  assert.equal(bull.periods[10].successRate, 100);
  assert.equal(bull.periods[10].sufficient, true);
  assert.equal(bull.score, 100);
  const noBenchmark = prepareResearchHistory([{ date: "2025-01-05", close: 100 }, { date: "2025-01-15", close: 110 }], [], "2026-06-01");
  const bear = evaluateResearchWindow(noBenchmark, "2027-01-05", "2027-01-15", { regime: "bear" });
  assert.equal(bear.periods[10].unknown, 1);
  assert.equal(bear.periods[10].samples, 0);
  assert.equal(bear.score, null);
});

test("marks missing history as insufficient instead of extrapolating longer periods", () => {
  const history = longHistory();
  history.prices = history.prices.filter((point) => point.time >= Date.UTC(2015, 0, 1));
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15");
  assert.equal(result.periods[10].available, 10);
  assert.equal(result.periods[10].sufficient, true);
  assert.equal(result.periods[20].available, 12);
  assert.equal(result.periods[20].sufficient, false);
  assert.equal(result.periods[30].required, 24);
});

test("handles year crossings, trading-day gaps and incomplete historical windows", () => {
  const history = prepareResearchHistory([
    { date: "2025-12-29", close: 100 },
    { date: "2026-01-05", close: 110 },
    { date: "2026-12-29", close: 100 },
    { date: "2027-01-05", close: 130 },
  ], [], "2026-12-31");
  const result = evaluateResearchWindow(history, "2027-12-28", "2028-01-05");
  assert.equal(result.observations.length, 1);
  assert.equal(result.observations[0].year, 2025);
  assert.equal(result.observations[0].entryDate, "2025-12-29");
  assert.ok(Math.abs(result.observations[0].returnPct - 10) < 1e-10);
});

test("does not bridge large price gaps or assign a stale benchmark regime", () => {
  const benchmark = Array.from({ length: 200 }, (_, index) => ({
    date: new Date(Date.UTC(2024, 5, 1) + index * 86400000),
    close: 100 + index,
  }));
  const history = prepareResearchHistory([
    { date: "2025-01-13", close: 100 }, { date: "2025-01-15", close: 110 },
    { date: "2026-01-05", close: 100 }, { date: "2026-01-15", close: 110 },
  ], benchmark, "2026-06-01");
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15");
  assert.deepEqual(result.observations.map((sample) => sample.year), [2026]);
  assert.equal(result.observations[0].regime, null);
});

test("does not roll February 29 into March in non-leap years", () => {
  assert.equal(parseCalendarDate("2025-02-29"), null);
  const history = prepareResearchHistory([
    { date: "2024-02-29", close: 100 }, { date: "2024-03-05", close: 105 },
    { date: "2025-03-01", close: 100 }, { date: "2025-03-05", close: 105 },
  ], [], "2027-01-01");
  const result = evaluateResearchWindow(history, "2028-02-29", "2028-03-05");
  assert.deepEqual(result.observations.map((sample) => sample.year), [2024]);
});

test("searches only fully contained future windows and limits results without hiding qualification count", () => {
  const result = searchResearchWindows(longHistory(), "2027-01-01", "2027-01-20", { minSuccess: 0 });
  assert.equal(result.results.length, 5);
  assert.ok(result.qualifyingWindows >= result.results.length);
  assert.ok(result.results.every((row) => row.startDate >= "2027-01-01" && row.endDate <= "2027-01-20" && row.durationDays % 5 === 0));
  assert.throws(() => searchResearchWindows(longHistory(), "2027-01-01", "2027-05-01"), /93/);
});
