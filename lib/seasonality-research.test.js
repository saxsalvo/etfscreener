import test from "node:test";
import assert from "node:assert/strict";
import { addResearchPaths, buildResearchTimeline, evaluateResearchWindow, groupResearchZones, meetsResearchAverageThreshold, netResearchReturn, parseCalendarDate, prepareResearchHistory, researchAdmission, researchAnnualCurve, researchBaseline, researchBenchmarkComparison, researchBestCandidate, researchCandidateZones, researchCorrelation, researchFunnel, researchHoldout, researchPeriod, researchPermutation, researchRangeSensitivity, researchRealizedWindow, researchSeriesQuality, researchStability, researchWalkForward, researchYearAudit, rotateResearchReturns, searchResearchWindows } from "./seasonality-research.js";
import { researchAssessment, researchTheme } from "./seasonality-notices.js";

test("series quality detects flat prices, jumps and repeated zero 20-session returns", () => {
  const points = (values) => values.map((price, i) => ({ time: Date.UTC(2020, 0, i + 1), price }));
  const flat = researchSeriesQuality(points(Array(252).fill(100)));
  assert.equal(flat.status, "invalid");
  assert.deepEqual(flat.issues.map((issue) => issue.code), ["flat", "zero20"]);
  const alternating = researchSeriesQuality(points(Array.from({ length: 252 }, (_, i) => 100 + i % 2)));
  assert.deepEqual(alternating.issues.map((issue) => issue.code), ["zero20"]);
  const jump = researchSeriesQuality(points(Array.from({ length: 252 }, (_, i) => (100 + i) * (i < 100 ? 1 : 2))));
  assert.deepEqual(jump.issues.map((issue) => issue.code), ["jump"]);
  assert.equal(researchSeriesQuality(points(Array.from({ length: 251 }, (_, i) => 100 + i))).status, "insufficient");
  assert.equal(researchSeriesQuality(points(Array.from({ length: 252 }, (_, i) => 100 + i))).status, "valid");
  const boundary = Array.from({ length: 252 }, (_, i) => i < 20 ? 100 : 100 + i - 19);
  assert.ok(researchSeriesQuality(points(boundary)).issues.some((issue) => issue.code === "flat" && issue.value === 20));
  const down = Array.from({ length: 252 }, (_, i) => i < 100 ? 100 + i : (100 + i - 1) / 2);
  assert.ok(researchSeriesQuality(points(down)).issues.some((issue) => issue.code === "jump" && issue.value === -50));
});

test("range sensitivity admits matching zones and returns their comparison statistics", () => {
  const prices = [];
  for (let year = 2005; year <= 2025; year += 1) {
    for (let time = Date.UTC(year, 0, 1); time < Date.UTC(year + 1, 0, 1); time += 86400000) {
      const day = (time - Date.UTC(year, 0, 1)) / 86400000;
      prices.push({ date: new Date(time), adjclose: 100 - day * 0.02 + Math.min(day, 30) * 1.5 });
    }
  }
  const history = prepareResearchHistory(prices, [], "2026-12-01");
  const result = researchRangeSensitivity(history, "2027-01-10", "2027-01-15",
    { mode: "search", referenceYear: 2015, regime: "all", trend: "all", coverage: 80, minSuccess: 60, resultLimit: null, baselineCache: new Map() },
    "TEST", [{ startDate: "2027-01-07", endDate: "2027-01-18" }])[0];
  assert.equal(result.admitted, 6);
  assert.ok(result.variants.every((item) => item.admitted && item.successRate === 100 && item.samples >= 10 && item.advantage > 0));
  assert.ok(result.minAdvantage > 0 && result.maxAdvantage >= result.minAdvantage);
});

test("assessment does not depend on verification outcomes and SLV is not in the health group", () => {
  const row = { admission: { eligible: true, advantage: 20 }, finalCheck: { complete: false } };
  assert.match(researchAssessment(row), /Soglie storiche superate/);
  assert.equal(row.admission.eligible, true);
  assert.equal(researchAssessment(row), researchAssessment({ ...row, finalCheck: { complete: true, available: true, successRate: 0, median: -20 } }));
  assert.equal(researchTheme("SLV"), null);
  assert.equal(researchTheme("FBT"), "health");
});

test("range sensitivity runs six translations and reports unmatched zones", () => {
  const history = longHistory();
  const result = researchRangeSensitivity(history, "2027-01-05", "2027-01-10",
    { mode: "search", referenceYear: 2015, regime: "all", trend: "all", coverage: 80, minSuccess: 100, resultLimit: null, baselineCache: new Map() },
    "TEST", [{ startDate: "2027-04-01", endDate: "2027-04-15" }]);
  assert.deepEqual(result[0].variants.map((item) => item.shift), [-3, -2, -1, 1, 2, 3]);
  assert.equal(result[0].variants[0].from, "2027-01-02");
  assert.ok(result[0].variants.every((item) => !item.admitted && item.reasons.includes("no_overlapping_zone")));
  assert.equal(result[0].admitted, 0);
  assert.equal(result[0].minAdvantage, null);
});

function longHistory() {
  const prices = [];
  const benchmark = [];
  for (let year = 1997; year <= 2026; year += 1) {
    const entry = Date.UTC(year, 0, 5);
    prices.push({ date: new Date(entry), adjclose: 100 }, { date: new Date(Date.UTC(year, 0, 15)), adjclose: year % 2 ? 95 : 110 });
    for (let day = 199; day > 0; day -= 1) benchmark.push({ date: new Date(entry - day * 86400000), adjclose: 100 });
    benchmark.push({ date: new Date(entry), adjclose: year % 2 ? 90 : 110 });
  }
  return prepareResearchHistory(prices, benchmark, "2026-06-01");
}

test("round-trip costs are applied consistently to historical, benchmark and realized returns", () => {
  const history = { ...longHistory(), costPct: 1 };
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { referenceYear: 2015 });
  const observation = result.observations.find((item) => item.year === 2014);
  assert.ok(Math.abs(observation.returnPct - 8.9) < 1e-10);
  assert.ok(Math.abs(researchRealizedWindow(history, observation.entryDate, observation.exitDate).returnPct - observation.returnPct) < 1e-10);
  const benchmarkHistory = { ...history, benchmark: [
    { time: Date.parse(`${observation.entryDate}T00:00:00Z`), price: 100 },
    { time: Date.parse(`${observation.exitDate}T00:00:00Z`), price: 105 },
  ] };
  const paired = researchBenchmarkComparison(benchmarkHistory, [observation]).observations[0];
  assert.ok(Math.abs(paired.benchmarkReturn - 3.95) < 1e-10);
  assert.ok(Math.abs(paired.excessReturn - 4.95) < 1e-10);
  assert.throws(() => netResearchReturn(1, 100));
});

test("walk-forward selection does not use outcomes in the test year, including a new-year crossing", () => {
  const prices = [];
  for (let year = 1990; year <= 2025; year += 1) {
    prices.push({ date: `${year}-12-30`, adjclose: 100 }, { date: `${year + 1}-01-15`, adjclose: 110 });
  }
  const options = { mode: "exact", referenceYear: 2015, regime: "all", trend: "all", coverage: 80 };
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const first = researchWalkForward(history, "2026-12-30", "2027-01-15", options);
  const changed = prepareResearchHistory(prices.map((quote) => quote.date === "2016-01-15" ? { ...quote, adjclose: 50 } : quote), [], "2026-06-01");
  const second = researchWalkForward(changed, "2026-12-30", "2027-01-15", options);
  assert.equal(first.years[0].year, 2016);
  assert.equal(first.years[0].trainingYear, 2014);
  assert.equal(first.years[0].entryDate, "2015-12-30");
  assert.equal(first.years[0].startDate, second.years[0].startDate);
  assert.equal(first.years[0].endDate, second.years[0].endDate);
  assert.notEqual(first.years[0].returnPct, second.years[0].returnPct);
  assert.equal(first.years.length, 10);
  const missing = prepareResearchHistory(prices.filter((quote) => quote.date !== "2016-01-15"), [], "2026-06-01");
  assert.equal(researchWalkForward(missing, "2026-12-30", "2027-01-15", options).cumulativePct, null);
});

test("walk-forward search selects without looking at the year being tested", () => {
  const quotes = [];
  for (let year = 2000; year <= 2025; year += 1) {
    for (let day = 1; day <= 20; day += 1) {
      quotes.push({ date: `${year}-01-${String(day).padStart(2, "0")}`, adjclose: 100 + day });
    }
  }
  const options = { mode: "search", referenceYear: 2015, regime: "all", trend: "all", coverage: 80, minSuccess: 60 };
  const baseline = researchWalkForward(prepareResearchHistory(quotes, [], "2026-06-01"), "2027-01-05", "2027-01-15", options);
  const altered = quotes.map((quote) => quote.date === "2016-01-15" ? { ...quote, adjclose: 50 } : quote);
  const changed = researchWalkForward(prepareResearchHistory(altered, [], "2026-06-01"), "2027-01-05", "2027-01-15", options);
  assert.ok(baseline.years[0].entryDate);
  assert.equal(baseline.years[0].startDate, changed.years[0].startDate);
  assert.equal(baseline.years[0].endDate, changed.years[0].endDate);
});

test("walk-forward training expands beyond 30 years instead of dropping older observations", () => {
  const quotes = [];
  for (let year = 1960; year <= 2025; year += 1) {
    quotes.push({ date: `${year}-01-05`, adjclose: 100 }, { date: `${year}-01-15`, adjclose: 105 });
  }
  const result = researchWalkForward(prepareResearchHistory(quotes, [], "2026-06-01"), "2027-01-05", "2027-01-15",
    { mode: "exact", referenceYear: 2000, regime: "all", trend: "all", coverage: 80 });
  assert.equal(result.trainingStartYear, 1971);
  assert.equal(result.years.at(-1).year, 2025);
  assert.equal(result.years.at(-1).trainingSamples, 54);
});

test("comparison and final periods are disjoint by completion year, including year-crossing windows", () => {
  const prices = [];
  for (let year = 2014; year <= 2025; year += 1) {
    prices.push({ date: `${year}-12-30`, adjclose: 100 }, { date: `${year + 1}-01-15`, adjclose: year % 2 ? 110 : 90 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const result = evaluateResearchWindow(history, "2026-12-30", "2027-01-15", { referenceYear: 2015 });
  const comparison = researchPeriod(history, result, 2016, 2020);
  const finalCheck = researchPeriod(history, result, 2021, 2025);
  assert.deepEqual(comparison.observations.map((sample) => sample.exitDate.slice(0, 4)), ["2020", "2019", "2018", "2017", "2016"]);
  assert.deepEqual(finalCheck.observations.map((sample) => sample.exitDate.slice(0, 4)), ["2025", "2024", "2023", "2022", "2021"]);
  assert.ok(result.observations.every((sample) => sample.exitDate <= "2015-12-31"));
  const cutoffHistory = { ...history, asOf: Date.UTC(2020, 11, 31) };
  assert.equal(researchPeriod(cutoffHistory, result, 2016, 2020).complete, false);
  assert.equal(researchBaseline(history, result, { referenceYear: 2015 }).years, 0);
});

test("year-crossing losses appear in the exit year and in the full-history worst", () => {
  const prices = [];
  for (let year = 2014; year <= 2024; year += 1) {
    const exitPrice = year === 2015 ? 79 : year === 2021 ? 70 : 105;
    prices.push({ date: `${year}-12-30`, adjclose: 100 }, { date: `${year + 1}-01-15`, adjclose: exitPrice });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const result = evaluateResearchWindow(history, "2026-12-30", "2027-01-15", { referenceYear: 2015 });
  const comparison = researchPeriod(history, result, 2016, 2020);
  const allHistory = researchPeriod(history, result, 2014, 2025);
  assert.equal(comparison.observations.find((sample) => sample.exitDate === "2016-01-15").entryDate, "2015-12-30");
  assert.ok(Math.abs(comparison.worst - (-21)) < 1e-10);
  assert.ok(Math.abs(allHistory.worst - (-30)) < 1e-10);
  assert.equal(allHistory.samples, 11);
});

test("year audit detects missing, duplicated, misassigned and filtered observations", () => {
  const prices = [];
  for (let year = 1985; year <= 2024; year += 1) {
    if (year === 2015) continue;
    prices.push({ date: `${year}-12-30`, adjclose: 100 }, { date: `${year + 1}-01-15`, adjclose: 110 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const options = { referenceYear: 2015 };
  const result = evaluateResearchWindow(history, "2026-12-30", "2027-01-15", options);
  const comparison = researchPeriod(history, result, 2016, 2020, options);
  const finalCheck = researchPeriod(history, result, 2021, 2025, options);
  const allHistory = researchPeriod(history, result, 1985, 2025, options);
  const audit = researchYearAudit(history, result, comparison, finalCheck, allHistory, options);
  assert.equal(audit.years.find((item) => item.year === 2016).status, "missing");
  assert.ok(audit.warnings.some((item) => item.year === 2016));
  assert.equal(audit.years.find((item) => item.year === 1987).status, "available");
  assert.equal(result.periods[30].available, 29);
  const altered = { ...comparison, observations: [...comparison.observations, comparison.observations[0], finalCheck.observations[0]] };
  const broken = researchYearAudit(history, result, altered, finalCheck, allHistory, options);
  assert.equal(broken.years.find((item) => item.year === 2020).status, "duplicate");
  assert.equal(broken.years.find((item) => item.year === 2025).status, "duplicate");
  const misplacedFinal = { ...finalCheck, observations: finalCheck.observations.filter((item) => item.exitDate !== "2025-01-15") };
  const misplaced = researchYearAudit(history, result,
    { ...comparison, observations: [...comparison.observations, finalCheck.observations[0]] }, misplacedFinal, allHistory, options);
  assert.equal(misplaced.years.find((item) => item.year === 2025).status, "misassigned");
  const omitted = researchYearAudit(history, result,
    { ...comparison, observations: comparison.observations.filter((item) => item.exitDate !== "2017-01-15") }, finalCheck, allHistory, options);
  assert.equal(omitted.years.find((item) => item.year === 2017).status, "omitted");
  const filteredOptions = { ...options, trend: "up" };
  const filteredResult = evaluateResearchWindow(history, result.startDate, result.endDate, filteredOptions);
  const filtered = researchYearAudit(history, filteredResult,
    researchPeriod(history, result, 2016, 2020, filteredOptions),
    researchPeriod(history, result, 2021, 2025, filteredOptions),
    researchPeriod(history, result, 1985, 2025, filteredOptions), filteredOptions);
  assert.equal(filtered.years.find((item) => item.year === 2017).status, "filter_unknown");
  assert.equal(filtered.warnings.some((item) => item.year === 2017), false);
});

test("a complete cross-year series has one observation per expected exit year without overlap", () => {
  const prices = [];
  for (let year = 1985; year <= 2024; year += 1) {
    prices.push({ date: `${year}-12-30`, adjclose: 100 }, { date: `${year + 1}-01-15`, adjclose: 105 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const options = { referenceYear: 2015 };
  const result = evaluateResearchWindow(history, "2026-12-30", "2027-01-15", options);
  const comparison = researchPeriod(history, result, 2016, 2020, options);
  const finalCheck = researchPeriod(history, result, 2021, 2025, options);
  const allHistory = researchPeriod(history, result, 1986, 2025, options);
  const audit = researchYearAudit(history, result, comparison, finalCheck, allHistory, options);
  assert.deepEqual(audit.warnings, []);
  assert.equal(audit.years.length, 39);
  assert.ok(audit.years.every((year) => year.status === "available"));
  assert.equal(audit.years.find((year) => year.year === 2015).period, "selection");
  assert.equal(audit.years.find((year) => year.year === 2016).period, "comparison");
  assert.equal(audit.years.find((year) => year.year === 2021).period, "final");
});

test("SPY comparison uses the ETF's exact entry and exit sessions", () => {
  const history = prepareResearchHistory([], [
    { date: "2016-01-04", adjclose: 100 }, { date: "2016-01-15", adjclose: 105 },
    { date: "2017-01-03", adjclose: 100 }, { date: "2017-01-13", adjclose: 110 },
  ], "2026-01-01");
  const records = [
    { year: 2015, entryDate: "2016-01-04", exitDate: "2016-01-15", returnPct: 8 },
    { year: 2016, entryDate: "2017-01-04", exitDate: "2017-01-13", returnPct: 20 },
  ];
  const result = researchBenchmarkComparison(history, records);
  assert.equal(result.samples, 1);
  assert.equal(result.total, 2);
  assert.ok(Math.abs(result.excessAverage - 3) < 1e-10);
  assert.equal(result.observations[1].benchmarkReturn, null);
});

test("funnel counts each instrument once at its furthest stage", () => {
  const tickers = ["ERR", "WAIT", "BIL", "BAD", "H", "S", "A", "C", "T", "PASS"];
  const stage = (ticker, eligibleWindows, successWindows, qualifyingWindows, comparisonPassedWindows, admittedWindows) =>
    ({ ticker, eligibleWindows, successWindows, qualifyingWindows, comparisonPassedWindows, admittedWindows });
  const reports = [stage("BIL", 1, 1, 1, 0, 0), { ticker: "BAD", quality: { status: "invalid" } }, stage("H", 0, 0, 0, 0, 0), stage("S", 1, 0, 0, 0, 0),
    stage("A", 2, 1, 0, 0, 0), stage("C", 2, 1, 1, 0, 0), stage("T", 2, 1, 1, 1, 0), stage("PASS", 5, 4, 3, 2, 1)];
  assert.deepEqual(researchFunnel(tickers, reports, [{ ticker: "ERR" }]),
    { pending: 1, error: 1, invalid: 1, reference: 1, history: 1, success: 1, average: 1, comparison: 1, stability: 1, admitted: 1 });
});

test("comparison excludes an actual exit in the prior year when the target exit is New Year's Day", () => {
  const history = prepareResearchHistory([
    { date: "2015-12-28", adjclose: 100 }, { date: "2015-12-31", adjclose: 105 },
    { date: "2016-12-28", adjclose: 100 }, { date: "2017-01-01", adjclose: 105 },
  ], [], "2026-06-01");
  const result = evaluateResearchWindow(history, "2026-12-28", "2027-01-01", { referenceYear: 2015 });
  const comparison = researchPeriod(history, result, 2016, 2020);
  assert.ok(comparison.observations.every((sample) => sample.exitDate >= "2016-01-01"));
  assert.equal(comparison.observations.some((sample) => sample.exitDate === "2015-12-31"), false);
});

test("admission requires training success, median, positive advantage and stable variants", () => {
  const comparison = { complete: true, samples: 5, successRate: 60, median: 0.1 };
  const baseline = { years: 5, advantage: 0.1 };
  assert.equal(researchAdmission(comparison, baseline, { stable: 17, valid: 24 }).eligible, true);
  assert.ok(researchAdmission({ ...comparison, successRate: 30 }, baseline, { stable: 17, valid: 24 }).reasons.includes("comparison_success"));
  assert.ok(researchAdmission({ ...comparison, median: 0 }, baseline, { stable: 17, valid: 24 }).reasons.includes("comparison_median"));
  assert.ok(researchAdmission(comparison, { ...baseline, advantage: 0 }, { stable: 17, valid: 24 }).reasons.includes("advantage"));
  assert.ok(researchAdmission(comparison, baseline, { stable: 9, valid: 48 }).reasons.includes("unstable"));
  assert.ok(researchAdmission({ ...comparison, samples: 4 }, baseline, { stable: 17, valid: 24 }).reasons.includes("comparison_insufficient"));
});

test("baseline compares non-overlapping session log returns and excludes incomplete years", () => {
  const prices = [];
  let price = 100;
  for (let time = Date.UTC(2009, 11, 25); time < Date.UTC(2021, 0, 1); time += 86400000) {
    const date = new Date(time);
    price *= Math.exp(date.getUTCMonth() === 0 && date.getUTCDate() > 5 && date.getUTCDate() <= 15 ? 0.01 : -0.001);
    prices.push({ date, adjclose: price });
  }
  const history = prepareResearchHistory(prices, [], "2021-01-01");
  const options = { referenceYear: 2020 };
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", options);
  const baseline = researchBaseline(history, result, options);
  assert.equal(baseline.years, 10);
  assert.ok(Math.abs(baseline.windowDaily - 1) < 1e-10);
  assert.ok(Math.abs(baseline.restDaily + 0.1) < 1e-10);
  assert.ok(Math.abs(baseline.advantage - 1.1) < 1e-10);
  const missing = { ...history, prices: [...history.prices], missingAdjustedDates: ["2019-08-02"] };
  assert.equal(researchBaseline(missing, result, options).years, 9);
});

test("cross-year baseline excludes the exact window from both calendar years", () => {
  const prices = [];
  let price = 100;
  for (let time = Date.UTC(2017, 11, 25); time < Date.UTC(2020, 0, 1); time += 86400000) {
    const date = new Date(time);
    const signal = (date.getUTCMonth() === 11 && date.getUTCDate() > 28) ||
      (date.getUTCMonth() === 0 && date.getUTCDate() <= 3);
    price *= Math.exp(signal ? 0.01 : -0.001);
    prices.push({ date, adjclose: price });
  }
  const history = prepareResearchHistory(prices, [], "2020-01-01");
  const result = { periods: { 10: { sufficient: true }, 15: {}, 20: {}, 30: {} },
    observations: [{ year: 2018, entryDate: "2018-12-28", exitDate: "2019-01-03" }] };
  const baseline = researchBaseline(history, result, { referenceYear: 2019 });
  assert.equal(baseline.years, 1);
  assert.ok(Math.abs(baseline.windowDaily - 1) < 1e-10);
  assert.ok(Math.abs(baseline.restDaily - (6 * 0.01 + 718 * -0.001) * 100 / 724) < 1e-10);
});

test("correlation requires 252 common returns and rejects a constant series", () => {
  const points = Array.from({ length: 254 }, (_, index) => ({
    time: Date.UTC(2025, 0, 1 + index), price: 100 + index + index % 5,
  }));
  const valid = researchCorrelation({ prices: points, benchmark: points });
  assert.ok(Math.abs(valid.value - 1) < 1e-12);
  assert.equal(valid.samples, 252);
  assert.equal(researchCorrelation({ prices: points.slice(0, 252), benchmark: points }).value, null);
  assert.equal(researchCorrelation({ prices: points.map((point) => ({ ...point, price: 100 })), benchmark: points }).value, null);
});

test("registered-window verification uses completed adjusted sessions and rejects unfinished or missing prices", () => {
  const history = prepareResearchHistory([
    { date: "2027-01-04", close: 90, adjclose: 100 },
    { date: "2027-01-15", close: 90, adjclose: 110 },
  ], [], "2027-01-16");
  const actual = researchRealizedWindow(history, "2027-01-02", "2027-01-15");
  assert.equal(actual.entryDate, "2027-01-04");
  assert.equal(actual.exitDate, "2027-01-15");
  assert.ok(Math.abs(actual.returnPct - 10) < 1e-10);
  assert.throws(() => researchRealizedWindow(history, "2027-01-02", "2027-01-16"), /non ancora completata/);
  assert.throws(() => researchRealizedWindow(history, "2026-12-01", "2027-01-15"), /non disponibili/);
});

test("merges overlapping ticker windows and chooses by training score then training worst loss", () => {
  const candidate = (ticker, startDate, endDate, eligible, advantage, worst) => ({
    ticker, startDate, endDate, durationDays: 10, admission: { eligible, advantage }, selection: { worst }, ranking: 70,
  });
  const zones = groupResearchZones([
    candidate("XBI", "2027-01-01", "2027-01-10", false, 40, -1),
    candidate("XBI", "2027-01-09", "2027-01-15", true, 5, -4),
    candidate("XBI", "2027-01-12", "2027-01-20", true, 5, -2),
    candidate("XBI", "2027-02-01", "2027-02-05", true, 3, -5),
  ]);
  assert.equal(zones.length, 2);
  assert.equal(zones[0].startDate, "2027-01-01");
  assert.equal(zones[0].endDate, "2027-01-20");
  assert.equal(zones[0].representative.startDate, "2027-01-12");
});

test("merges timeline zones and retains score changes, gaps, and inclusive date boundaries", () => {
  const timeline = buildResearchTimeline([
    { startDate: "2026-12-29", endDate: "2027-01-03", ranking: 40 },
    { startDate: "2027-01-02", endDate: "2027-01-07", ranking: 70 },
    { startDate: "2027-01-10", endDate: "2027-01-11", ranking: 50 },
    { startDate: "2027-01-08", endDate: "2027-01-09", ranking: null },
  ], "2026-12-30", "2027-01-10");
  assert.equal(timeline.total, 12);
  assert.deepEqual(timeline.segments, [
    { start: 0, end: 3, value: 40 },
    { start: 3, end: 9, value: 70 },
    { start: 11, end: 12, value: 50 },
  ]);
  assert.deepEqual(timeline.zones, [{ start: 0, end: 9 }, { start: 11, end: 12 }]);
  const adjacent = buildResearchTimeline([
    { startDate: "2027-01-01", endDate: "2027-01-02", ranking: 50 },
    { startDate: "2027-01-03", endDate: "2027-01-04", ranking: 50 },
  ], "2027-01-01", "2027-01-05");
  assert.deepEqual(adjacent.zones, [{ start: 0, end: 4 }]);
  assert.deepEqual(adjacent.segments, [{ start: 0, end: 4, value: 50 }]);
  assert.throws(() => buildResearchTimeline([{ startDate: "bad", endDate: "2027-01-02", ranking: 50 }], "2027-01-01", "2027-01-05"), /Finestra/);
});

test("uses adjusted prices exclusively and reports missing adjusted quotes", () => {
  const history = prepareResearchHistory([
    { date: "2025-01-05", close: 100, adjclose: 50 },
    { date: "2025-01-10", close: 120 },
    { date: "2025-01-15", close: 110, adjclose: 55 },
  ], [{ date: "2025-01-05", close: 100 }], "2026-06-01");
  assert.equal(history.missingAdjusted, 1);
  assert.equal(history.missingBenchmarkAdjusted, 1);
  assert.deepEqual(history.prices.map((point) => point.price), [50, 55]);
  assert.ok(Math.abs(evaluateResearchWindow(history, "2027-01-05", "2027-01-15").observations[0].returnPct - 10) < 1e-10);
  assert.equal(history.benchmark.length, 0);
});

test("compares all requested horizons and classifies each historical entry without future prices", () => {
  const result = evaluateResearchWindow(longHistory(), "2027-01-05", "2027-01-15");
  assert.equal(result.periods[10].available, 10);
  assert.equal(result.periods[30].available, 30);
  assert.equal(result.periods[30].bull.samples, 15);
  assert.equal(result.periods[30].bear.samples, 15);
  assert.equal(result.periods[30].bull.successRate, 100);
  assert.equal(result.periods[30].bear.successRate, 0);
  assert.equal(result.periods[30].median.toFixed(1), "2.5");
  assert.equal(result.periods[30].dispersion.toFixed(1), "7.5");
  assert.equal(result.score, 50);
  assert.equal(result.observations[0].year, 2026);
});

test("combines the prior ETF trend and market filters, excluding unknown trends", () => {
  const prices = [];
  for (let year = 2016; year <= 2025; year += 1) {
    const entry = Date.UTC(year, 0, 5);
    for (let day = 20; day > 0; day -= 1) {
      prices.push({ date: new Date(entry - day * 86400000), adjclose: year % 2 ? 110 : 90 });
    }
    prices.push({ date: new Date(entry), adjclose: 100 }, { date: new Date(Date.UTC(year, 0, 15)), adjclose: 110 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const up = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "up" });
  assert.equal(up.periods[15].available, 10);
  assert.equal(up.periods[15].samples, 5);
  assert.equal(up.periods[15].successRate, 100);
  assert.equal(up.observations.find((record) => record.year === 2024).trend, "up");
  const down = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "down" });
  assert.equal(down.periods[15].samples, 5);
  const combined = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "up", regime: "bull" });
  assert.equal(combined.periods[15].samples, 0);
  assert.equal(combined.score, null);
  assert.throws(() => evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "invalid" }), /Parametri/);
  assert.equal(evaluateResearchWindow(longHistory(), "2027-01-05", "2027-01-15", { trend: "up" }).periods[10].samples, 0);
});

test("normalizes each historical path to its actual entry and aligns cross-year dates", () => {
  const history = prepareResearchHistory([
    { date: "2025-12-29", adjclose: 100 },
    { date: "2026-01-02", adjclose: 105 },
    { date: "2026-01-05", adjclose: 110 },
  ], [], "2026-06-01");
  const result = addResearchPaths(history, evaluateResearchWindow(history, "2027-12-28", "2028-01-05"));
  const path = result.observations[0].path;
  assert.deepEqual(path.map((point) => point.day), [1, 5, 8]);
  assert.equal(path[0].returnPct, 0);
  assert.ok(Math.abs(path[2].returnPct - 10) < 1e-10);
  assert.ok(Math.abs(path[2].returnPct - result.observations[0].returnPct) < 1e-10);
});

test("treats a flat prior return as non-positive and rejects stale prior history", () => {
  const prices = [];
  for (let day = 20; day >= 0; day -= 1) prices.push({ date: new Date(Date.UTC(2025, 0, 5) - day * 86400000), adjclose: 100 });
  prices.push({ date: "2025-01-15", adjclose: 110 });
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  let result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "down" });
  assert.equal(result.observations[0].priorReturn, 0);
  assert.equal(result.periods[15].samples, 1);
  history.prices[0].time -= 30 * 86400000;
  result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "down" });
  assert.equal(result.observations[0].priorReturn, null);
  assert.equal(result.periods[15].samples, 0);
});

test("regime filtering uses entry-day SPY and requires at least five matching samples", () => {
  const history = longHistory();
  const bull = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { regime: "bull" });
  assert.equal(bull.periods[10].samples, 5);
  assert.equal(bull.periods[10].successRate, 100);
  assert.equal(bull.periods[10].sufficient, true);
  assert.equal(bull.score, 100);
  const noBenchmark = prepareResearchHistory([{ date: "2025-01-05", adjclose: 100 }, { date: "2025-01-15", adjclose: 110 }], [], "2026-06-01");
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
    { date: "2025-12-29", adjclose: 100 },
    { date: "2026-01-05", adjclose: 110 },
    { date: "2026-12-29", adjclose: 100 },
    { date: "2027-01-05", adjclose: 130 },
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
    adjclose: 100 + index,
  }));
  const history = prepareResearchHistory([
    { date: "2025-01-13", adjclose: 100 }, { date: "2025-01-15", adjclose: 110 },
    { date: "2026-01-05", adjclose: 100 }, { date: "2026-01-15", adjclose: 110 },
  ], benchmark, "2026-06-01");
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15");
  assert.deepEqual(result.observations.map((sample) => sample.year), [2026]);
  assert.equal(result.observations[0].regime, null);
});

test("does not roll February 29 into March in non-leap years", () => {
  assert.equal(parseCalendarDate("2025-02-29"), null);
  const history = prepareResearchHistory([
    { date: "2024-02-29", adjclose: 100 }, { date: "2024-03-05", adjclose: 105 },
    { date: "2025-03-01", adjclose: 100 }, { date: "2025-03-05", adjclose: 105 },
  ], [], "2027-01-01");
  const result = evaluateResearchWindow(history, "2028-02-29", "2028-03-05");
  assert.deepEqual(result.observations.map((sample) => sample.year), [2024]);
});

test("searches only fully contained future windows and limits results without hiding qualification count", () => {
  const result = searchResearchWindows(longHistory(), "2027-01-01", "2027-01-20", { minSuccess: 0 });
  assert.equal(result.results.length, 5);
  assert.ok(result.qualifyingWindows >= result.results.length);
  assert.ok(result.results.every((row) => row.startDate >= "2027-01-01" && row.endDate <= "2027-01-20" && row.durationDays % 5 === 0));
  const all = searchResearchWindows(longHistory(), "2027-01-01", "2027-01-20", { minSuccess: 0, resultLimit: null });
  assert.equal(all.results.length, all.qualifyingWindows);
  assert.ok(all.results.length > 5);
  assert.throws(() => searchResearchWindows(longHistory(), "2027-01-01", "2027-05-01"), /93/);
});

test("comparison and admission do not change when exploratory-period prices change", () => {
  const history = longHistory();
  const changed = { ...history, prices: history.prices.map((point) => point.time >= Date.UTC(2021, 0, 1)
    ? { ...point, price: point.price * (new Date(point.time).getUTCDate() === 15 ? 2 : 1) } : point) };
  const options = { referenceYear: 2015, minSuccess: 0, mode: "search" };
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", options);
  const changedResult = evaluateResearchWindow(changed, "2027-01-05", "2027-01-15", options);
  const comparison = researchPeriod(history, result, 2016, 2020, options);
  const changedComparison = researchPeriod(changed, changedResult, 2016, 2020, options);
  const baseline = researchBaseline(history, result, options);
  const changedBaseline = researchBaseline(changed, changedResult, options);
  assert.deepEqual(comparison, changedComparison);
  assert.deepEqual(baseline, changedBaseline);
  assert.deepEqual(researchAdmission(result.periods[10], baseline, researchStability(history, result, options)),
    researchAdmission(changedResult.periods[10], changedBaseline, researchStability(changed, changedResult, options)));
  assert.notEqual(researchPeriod(history, result, 2021, 2025).average, researchPeriod(changed, changedResult, 2021, 2025).average);
});

test("requires every sufficient horizon to meet the optional average return threshold", () => {
  const history = longHistory();
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15");
  assert.equal(meetsResearchAverageThreshold(result), true);
  assert.equal(meetsResearchAverageThreshold(result, 2.5), true);
  assert.equal(meetsResearchAverageThreshold(result, 2.6), false);
  const bear = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { regime: "bear" });
  assert.equal(meetsResearchAverageThreshold(bear, -5), true);
  assert.equal(meetsResearchAverageThreshold(bear, -4.9), false);
  history.prices = history.prices.filter((point) => point.time >= Date.UTC(2019, 0, 1));
  const shortHistory = evaluateResearchWindow(history, "2027-01-05", "2027-01-15");
  assert.equal(shortHistory.periods[10].sufficient, true);
  assert.equal(shortHistory.periods[15].sufficient, false);
  assert.equal(meetsResearchAverageThreshold(shortHistory, 2.5), true);
  const noMatches = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", { trend: "up" });
  assert.equal(meetsResearchAverageThreshold(noMatches), true);
  assert.equal(meetsResearchAverageThreshold(noMatches, -100), false);
  assert.throws(() => meetsResearchAverageThreshold(result, NaN), /rendimento/);
});

test("filters search candidates before limiting results and reports the filtered count", () => {
  const prices = [];
  for (let year = 1997; year <= 2026; year += 1) {
    for (let day = 1; day <= 20; day += 1) prices.push({ date: new Date(Date.UTC(year, 0, day)), adjclose: 100 + day - 1 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const unfiltered = searchResearchWindows(history, "2027-01-01", "2027-01-20", { minSuccess: 0 });
  const filtered = searchResearchWindows(history, "2027-01-01", "2027-01-20", { minSuccess: 0, minAverage: 10 });
  assert.ok(unfiltered.results.some((result) => !meetsResearchAverageThreshold(result, 10)));
  assert.ok(filtered.qualifyingWindows > 0 && filtered.qualifyingWindows < unfiltered.qualifyingWindows);
  assert.ok(filtered.results.every((result) => meetsResearchAverageThreshold(result, 10)));
  assert.throws(() => searchResearchWindows(history, "2027-01-01", "2027-01-20", { minAverage: Infinity }), /rendimento/);
});

test("anchors training horizons to the cutoff and excludes later exits and insufficient history spans", () => {
  const history = longHistory();
  history.prices = history.prices.filter((point) => point.time >= Date.UTC(2000, 0, 1));
  const options = { referenceYear: 2015, minSuccess: 0 };
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", options);
  assert.equal(result.periods[10].available, 10);
  assert.equal(result.periods[15].available, 15);
  assert.equal(result.periods[20].available, 16);
  assert.equal(result.periods[20].fullSpan, false);
  assert.equal(result.periods[20].sufficient, false);
  assert.equal(result.observations[0].year, 2015);
  const holdout = researchHoldout(history, result, 2015, options);
  assert.equal(holdout.samples, 11);
  assert.equal(holdout.observations.at(-1).year, 2016);

  const crossing = prepareResearchHistory([
    { date: "2015-12-29", adjclose: 100 }, { date: "2016-01-05", adjclose: 110 },
    { date: "2016-12-29", adjclose: 100 }, { date: "2017-01-05", adjclose: 120 },
  ], [], "2026-06-01");
  const crossResult = evaluateResearchWindow(crossing, "2027-12-28", "2028-01-05", options);
  assert.deepEqual(crossResult.observations, []);
  assert.deepEqual(researchHoldout(crossing, crossResult, 2015).observations.map((sample) => sample.year), [2016]);
});

test("selection and ranking are unaffected by out-of-sample price changes", () => {
  const history = longHistory();
  const options = { referenceYear: 2015, minSuccess: 0, minAverage: 0 };
  const before = searchResearchWindows(history, "2027-01-01", "2027-01-20", options);
  const changed = { ...history, prices: history.prices.map((point) => point.time >= Date.UTC(2016, 0, 1) ? { ...point, price: point.price * (new Date(point.time).getUTCDate() === 5 ? 2 : 0.5) } : point) };
  const after = searchResearchWindows(changed, "2027-01-01", "2027-01-20", options);
  assert.deepEqual(after, before);
  assert.ok(before.results.length > 0);
  assert.notEqual(researchHoldout(history, before.results[0], 2015).average, researchHoldout(changed, before.results[0], 2015).average);
  assert.deepEqual(researchBaseline(history, before.results[0], options), researchBaseline(changed, after.results[0], options));
  assert.deepEqual(researchStability(history, before.results[0], options), researchStability(changed, after.results[0], options));
});

test("holdout, baseline and stability report their sample sizes and insufficient verification", () => {
  const prices = [];
  for (let year = 2000; year <= 2026; year += 1) {
    for (let day = 0; day < 365; day += 1) prices.push({ date: new Date(Date.UTC(year, 0, 1) + day * 86400000), adjclose: 100 + day / 10 });
  }
  const history = prepareResearchHistory(prices, [], "2026-06-01");
  const options = { referenceYear: 2015, minSuccess: 0, mode: "search" };
  const result = evaluateResearchWindow(history, "2027-01-05", "2027-01-15", options);
  const baseline = researchBaseline(history, result, options);
  assert.equal(baseline.years, 15);
  assert.ok(Number.isFinite(baseline.windowDaily));
  assert.ok(Number.isFinite(baseline.restDaily));
  const stability = researchStability(history, result, options);
  assert.equal(stability.valid, 48);
  assert.equal(stability.stable, 48);
  const holdout = researchHoldout(history, result, 2023, options);
  assert.equal(holdout.available, false);
});

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function syntheticHistory(seed, pattern = 0, asOf = "2021-01-01") {
  const random = seededRandom(seed);
  const quotes = [];
  let price = 100;
  for (let time = Date.UTC(2009, 11, 25); time < Date.parse(`${asOf}T00:00:00Z`); time += 86400000) {
    const date = new Date(time);
    const seasonal = date.getUTCMonth() === 2 && date.getUTCDate() <= 15 ? pattern : 0;
    price *= Math.exp((random() - 0.5) * 0.02 + seasonal);
    quotes.push({ date, adjclose: price });
  }
  return prepareResearchHistory(quotes, [], asOf);
}

const syntheticOptions = { mode: "search", referenceYear: 2020, regime: "all", trend: "all", coverage: 80, minSuccess: 60, resultLimit: null };
const syntheticStart = "2027-03-01";
const syntheticEnd = "2027-03-16";

test("full candidate admission and ordering ignore changes in all five verification years", () => {
  const history = syntheticHistory(10, 0.004, "2026-01-01");
  const altered = { ...history, prices: history.prices.map((point) => point.time >= Date.UTC(2021, 0, 1)
    ? { ...point, price: point.price * (new Date(point.time).getUTCDate() <= 15 ? 0.7 : 1.3) } : point) };
  const before = researchCandidateZones(history, syntheticStart, syntheticEnd, syntheticOptions, "TEST");
  const after = researchCandidateZones(altered, syntheticStart, syntheticEnd, syntheticOptions, "TEST");
  assert.ok(before.zones.some((zone) => zone.representative.admission.eligible));
  assert.deepEqual(after, before);
  const result = before.zones[0].representative;
  assert.notEqual(researchPeriod(history, result, 2021, 2025).average, researchPeriod(altered, result, 2021, 2025).average);
});

test("yearly rotations preserve each year's returns and reject gaps", () => {
  const history = syntheticHistory(123);
  const rotated = rotateResearchReturns(history, () => 0.42);
  for (const year of [2010, 2016, 2020]) {
    const before = history.prices.findLast((point) => new Date(point.time).getUTCFullYear() === year);
    const after = rotated.prices.findLast((point) => new Date(point.time).getUTCFullYear() === year);
    assert.ok(Math.abs(Math.log(after.price / before.price)) < 1e-10);
  }
  assert.notEqual(rotated.prices[30].price, history.prices[30].price);
  assert.throws(() => rotateResearchReturns({ ...history, missingAdjustedDates: ["2018-05-10"] }), /mancanti/);
  assert.throws(() => researchPermutation({ ...history, asOf: Date.UTC(2022, 0, 1) }, syntheticStart, syntheticEnd, syntheticOptions, "TEST"), /esclusivamente/);
  assert.throws(() => researchPermutation({ ...history, prices: [...history.prices, { time: Date.UTC(2022, 0, 1), price: 100 }] },
    syntheticStart, syntheticEnd, syntheticOptions, "TEST"), /esclusivamente/);
});

test("annual mean curve compounds aligned log returns and detrending removes the annual drift", () => {
  const quotes = [];
  let price = 100;
  for (let time = Date.UTC(2019, 11, 25); time < Date.UTC(2021, 0, 1); time += 86400000) {
    price *= Math.exp(0.001);
    quotes.push({ date: new Date(time), adjclose: price });
  }
  const history = prepareResearchHistory(quotes, [], "2021-01-01");
  const curve = researchAnnualCurve(history, 2020);
  assert.deepEqual(curve.years.map((year) => year.year), [2020]);
  assert.ok(Math.abs(curve.mean[59].returnPct - Math.expm1(0.061) * 100) < 1e-9);
  assert.ok(Math.abs(curve.mean[364].returnPct - Math.expm1(0.366) * 100) < 1e-9);
  assert.ok(Math.abs(researchAnnualCurve(history, 2020, true).mean[364].returnPct) < 1e-9);
});

test("permutation detects an injected seasonal pattern with the full selection", () => {
  const history = syntheticHistory(12345678, 0.004);
  const result = researchPermutation(history, syntheticStart, syntheticEnd, syntheticOptions, "TEST",
    { iterations: 199, random: seededRandom(42) });
  const best = researchBestCandidate(history, syntheticStart, syntheticEnd, syntheticOptions, "TEST");
  assert.ok(best.admission.eligible);
  assert.equal(result.bestScore, best.ranking);
  assert.ok(result.pValue <= 0.05, `p=${result.pValue}`);
  assert.equal(result.pValue, (1 + result.extreme) / 200);
});

test("permutation has a limited false-positive rate on independent random series", (t) => {
  let falsePositives = 0;
  let selected = 0;
  const trials = 100;
  for (let trial = 0; trial < trials; trial += 1) {
    const history = syntheticHistory(7000 + trial);
    if (!researchBestCandidate(history, syntheticStart, syntheticEnd, syntheticOptions, "TEST")) continue;
    selected += 1;
    const result = researchPermutation(history, syntheticStart, syntheticEnd, syntheticOptions, "TEST",
      { iterations: 99, random: seededRandom(19000 + trial) });
    if (result.pValue <= 0.05) falsePositives += 1;
  }
  assert.ok(selected > 10, `selected=${selected}`);
  t.diagnostic(`${falsePositives}/${trials} false positives; ${selected} searches produced an eligible candidate`);
  assert.ok(falsePositives <= 10, `${falsePositives}/${trials} false positives; selected ${selected}`);
});

test("checks full horizon history correctly when February 29 falls in a non-leap start year", () => {
  const history = prepareResearchHistory([
    { date: "2000-02-28", adjclose: 100 },
    { date: "2008-02-29", adjclose: 100 },
    { date: "2008-03-05", adjclose: 110 },
  ], [], "2026-06-01");
  const result = evaluateResearchWindow(history, "2028-02-29", "2028-03-05", { referenceYear: 2015 });
  assert.equal(result.periods[10].fullSpan, true);
  assert.deepEqual(result.observations.map((sample) => sample.year), [2008]);
});
