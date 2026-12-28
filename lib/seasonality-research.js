const DAY = 86400000;
export const RESEARCH_YEARS = [10, 15, 20, 30];

export function netResearchReturn(gross, costPct = 0) {
  if (!Number.isFinite(gross) || !Number.isFinite(costPct) || costPct < 0 || costPct >= 100) throw new Error("Rendimento o costo non valido");
  if (costPct === 0) return gross;
  return ((1 + gross / 100) * (1 - costPct / 100) - 1) * 100;
}

export function buildResearchTimeline(windows, startDate, endDate) {
  const first = parseCalendarDate(startDate);
  const last = parseCalendarDate(endDate);
  if (first == null || last == null || last < first) throw new Error("Intervallo della mappa non valido");
  const total = (last - first) / DAY + 1;
  const intervals = windows.filter((window) => Number.isFinite(window.ranking)).map((window) => {
    const start = parseCalendarDate(window.startDate);
    const end = parseCalendarDate(window.endDate);
    if (start == null || end == null || end < start) throw new Error("Finestra della mappa non valida");
    return { start: Math.max(0, (start - first) / DAY), end: Math.min(total, (end - first) / DAY + 1), value: window.ranking };
  }).filter((window) => window.start < window.end);
  const boundaries = [...new Set(intervals.flatMap((window) => [window.start, window.end]))].sort((a, b) => a - b);
  const segments = [];
  const zones = [];
  for (let index = 0; index + 1 < boundaries.length; index += 1) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    const active = intervals.filter((window) => window.start < end && window.end > start);
    if (!active.length) continue;
    const value = Math.max(...active.map((window) => window.value));
    const previous = segments.at(-1);
    if (previous && previous.end === start && previous.value === value) previous.end = end;
    else segments.push({ start, end, value });
    const zone = zones.at(-1);
    if (zone && zone.end === start) zone.end = end;
    else zones.push({ start, end });
  }
  return { total, segments, zones };
}

export function parseCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : null;
}

function calendarDate(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function inYear(time, year) {
  const date = new Date(time);
  const candidate = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
  return new Date(candidate).getUTCMonth() === date.getUTCMonth() ? candidate : null;
}

function lowerBound(points, time) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (points[middle].time < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

function normalizeQuotes(quotes, asOf) {
  const byDay = new Map();
  let missingAdjusted = 0;
  const missingAdjustedDates = [];
  for (const quote of quotes) {
    if (quote.date == null) continue;
    const date = new Date(quote.date);
    if (!Number.isFinite(date.getTime())) continue;
    const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    if (time >= asOf) continue;
    const price = quote.adjclose;
    if (!Number.isFinite(price) || price <= 0) {
      missingAdjusted += 1;
      missingAdjustedDates.push(calendarDate(time));
      continue;
    }
    byDay.set(time, { time, price });
  }
  return { points: [...byDay.values()].sort((a, b) => a.time - b.time), missingAdjusted, missingAdjustedDates };
}

export function prepareResearchHistory(quotes, benchmarkQuotes, asOfDate) {
  const asOf = parseCalendarDate(asOfDate);
  if (asOf == null) throw new Error("Data di riferimento non valida");
  const priceData = normalizeQuotes(quotes, asOf);
  const benchmarkData = normalizeQuotes(benchmarkQuotes, asOf);
  const prices = priceData.points;
  const benchmark = benchmarkData.points;
  let total = 0;
  for (let i = 0; i < benchmark.length; i += 1) {
    total += benchmark[i].price;
    if (i >= 200) total -= benchmark[i - 200].price;
    benchmark[i].regime = i >= 199 ? (benchmark[i].price >= total / 200 ? "bull" : "bear") : null;
  }
  return { prices, benchmark, asOf, missingAdjusted: priceData.missingAdjusted, missingBenchmarkAdjusted: benchmarkData.missingAdjusted,
    missingAdjustedDates: priceData.missingAdjustedDates, missingBenchmarkAdjustedDates: benchmarkData.missingAdjustedDates };
}

export function researchSeriesQuality(prices) {
  const issues = [];
  let longestFlat = prices.length ? 1 : 0;
  let flat = longestFlat;
  let maxJump = null;
  let zeros20 = 0;
  for (let i = 1; i < prices.length; i += 1) {
    flat = prices[i].price === prices[i - 1].price ? flat + 1 : 1;
    longestFlat = Math.max(longestFlat, flat);
    const change = prices[i].price / prices[i - 1].price - 1;
    if (Math.abs(change) >= 0.5 && (!maxJump || Math.abs(change) > Math.abs(maxJump.change))) {
      maxJump = { date: calendarDate(prices[i].time), change };
    }
    if (i >= 20 && prices[i].price === prices[i - 20].price) zeros20 += 1;
  }
  const comparisons20 = Math.max(0, prices.length - 20);
  if (prices.length >= 252) {
    if (longestFlat >= 20) issues.push({ code: "flat", value: longestFlat });
    if (maxJump) issues.push({ code: "jump", value: maxJump.change * 100, date: maxJump.date });
    if (zeros20 / comparisons20 >= 0.8) issues.push({ code: "zero20", value: 100 * zeros20 / comparisons20 });
  }
  return { status: prices.length < 252 ? "insufficient" : issues.length ? "invalid" : "valid",
    samples: prices.length, longestFlat, zero20: zeros20, comparisons20, issues };
}

export function researchQualityIssue(issue, lang = "it") {
  const it = lang === "it";
  if (issue.code === "flat") return it ? `${issue.value} sedute consecutive con prezzo identico` : `${issue.value} consecutive identical closes`;
  if (issue.code === "jump") return it ? `salto giornaliero ${issue.value.toFixed(2)}% il ${issue.date}` : `daily jump ${issue.value.toFixed(2)}% on ${issue.date}`;
  if (issue.code === "zero20") return it ? `${issue.value.toFixed(1)}% di rendimenti a 20 sedute nulli` : `${issue.value.toFixed(1)}% zero 20-session returns`;
  return issue.code;
}

function summarize(records) {
  if (!records.length) return { samples: 0, successRate: null, average: null, median: null, worst: null, best: null, dispersion: null };
  const returns = records.map((record) => record.returnPct).sort((a, b) => a - b);
  const middle = Math.floor(returns.length / 2);
  const average = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  return {
    samples: records.length,
    successRate: 100 * records.filter((record) => record.returnPct > 0).length / records.length,
    average,
    median: returns.length % 2 ? returns[middle] : (returns[middle - 1] + returns[middle]) / 2,
    worst: returns[0],
    best: returns[returns.length - 1],
    dispersion: Math.sqrt(returns.reduce((sum, value) => sum + (value - average) ** 2, 0) / returns.length),
  };
}

function windowRecords(history, start, end, firstYear, lastYear) {
  const startYear = new Date(start).getUTCFullYear();
  const yearOffset = new Date(end).getUTCFullYear() - startYear;
  const records = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    const historicalStart = inYear(start, year);
    const historicalEnd = inYear(end, year + yearOffset);
    if (historicalStart == null || historicalEnd == null || historicalEnd >= history.asOf) continue;
    const entryIndex = lowerBound(history.prices, historicalStart);
    const entry = history.prices[entryIndex];
    const exit = history.prices[lowerBound(history.prices, historicalEnd + DAY) - 1];
    if (!entry || !exit || entry.time > historicalStart + 7 * DAY || exit.time < historicalEnd - 7 * DAY || exit.time <= entry.time) continue;
    const market = history.benchmark[lowerBound(history.benchmark, entry.time + DAY) - 1];
    const marketRegime = market && entry.time - market.time <= 7 * DAY ? market.regime : null;
    const prior = history.prices[entryIndex - 20];
    const priorReturn = prior && entry.time - prior.time <= 45 * DAY ? (entry.price / prior.price - 1) * 100 : null;
    records.push({
      year,
      entryDate: calendarDate(entry.time),
      exitDate: calendarDate(exit.time),
      returnPct: netResearchReturn((exit.price / entry.price - 1) * 100, history.costPct ?? 0),
      regime: marketRegime,
      priorReturn,
      trend: priorReturn == null ? null : priorReturn > 0 ? "up" : "down",
    });
  }
  return records;
}

function matchesFilters(record, regime, trend) {
  return (regime === "all" || record.regime === regime) && (trend === "all" || record.trend === trend);
}

export function evaluateResearchWindow(history, startDate, endDate, { regime = "all", trend = "all", coverage = 80, referenceYear = null } = {}) {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (start == null || end == null || end <= start) throw new Error("Intervallo stagionale non valido");
  if (!["all", "bull", "bear"].includes(regime) || !["all", "up", "down"].includes(trend) || !Number.isFinite(coverage) || coverage < 50 || coverage > 100 ||
      (referenceYear != null && (!Number.isInteger(referenceYear) || referenceYear >= new Date(start).getUTCFullYear()))) {
    throw new Error("Parametri stagionali non validi");
  }
  const lastYear = referenceYear ?? new Date(start).getUTCFullYear() - 1;
  const cutoff = referenceYear == null ? history.asOf : Math.min(history.asOf, Date.UTC(referenceYear + 1, 0, 1));
  const trainingHistory = { ...history, asOf: cutoff };
  const records = windowRecords(trainingHistory, start, end, lastYear - 29, lastYear);

  const periods = {};
  for (const years of RESEARCH_YEARS) {
    const available = records.filter((record) => record.year >= lastYear - years + 1);
    const selected = available.filter((record) => matchesFilters(record, regime, trend));
    const firstExpected = inYear(start, lastYear - years + 1) ??
      Date.UTC(lastYear - years + 1, new Date(start).getUTCMonth(), new Date(start).getUTCDate() - 1);
    const fullSpan = referenceYear == null || (firstExpected != null && history.prices.length > 0 && history.prices[0].time <= firstExpected + 7 * DAY);
    const stats = summarize(selected);
    periods[years] = {
      ...stats,
      available: available.length,
      required: Math.ceil(years * coverage / 100),
      fullSpan,
      sufficient: fullSpan && available.length >= Math.ceil(years * coverage / 100) && selected.length >= 5,
      bull: summarize(available.filter((record) => record.regime === "bull")),
      bear: summarize(available.filter((record) => record.regime === "bear")),
      unknown: available.filter((record) => !record.regime).length,
    };
  }
  const eligible = RESEARCH_YEARS.map((years) => periods[years]).filter((stats) => stats.sufficient);
  return {
    startDate,
    endDate,
    durationDays: (end - start) / DAY,
    periods,
    score: eligible.length ? Math.min(...eligible.map((stats) => stats.successRate)) : null,
    observations: records.reverse(),
  };
}

export function researchRanking(result) {
  const periods = RESEARCH_YEARS.map((years) => result.periods[years]).filter((stats) => stats.sufficient);
  if (!periods.length) return null;
  const clamp = (value) => Math.max(0, Math.min(100, value));
  const success = Math.min(...periods.map((stats) => stats.successRate));
  const median = Math.min(...periods.map((stats) => stats.median));
  const worst = Math.min(...periods.map((stats) => stats.worst));
  const samples = Math.min(...periods.map((stats) => stats.samples));
  return 0.4 * success + 0.25 * clamp(50 + median * 10) + 0.2 * clamp(100 + worst * 10) + 0.15 * clamp(samples * 5);
}

export function researchHoldout(history, result, referenceYear, options = {}) {
  const start = parseCalendarDate(result.startDate);
  const end = parseCalendarDate(result.endDate);
  const lastYear = new Date(history.asOf).getUTCFullYear();
  const records = windowRecords(history, start, end, referenceYear + 1, lastYear)
    .filter((record) => matchesFilters(record, options.regime ?? "all", options.trend ?? "all"));
  return { ...summarize(records), available: records.length >= 5, observations: records.reverse() };
}

export function researchPeriod(history, result, firstYear, lastYear, options = {}) {
  const start = parseCalendarDate(result.startDate);
  const end = parseCalendarDate(result.endDate);
  const yearOffset = new Date(end).getUTCFullYear() - new Date(start).getUTCFullYear();
  const cutoff = Math.min(history.asOf, Date.UTC(lastYear + 1, 0, 1));
  const records = windowRecords({ ...history, asOf: cutoff }, start, end, firstYear - yearOffset, lastYear - yearOffset)
    .filter((record) => {
      const exitYear = Number(record.exitDate.slice(0, 4));
      return exitYear >= firstYear && exitYear <= lastYear && matchesFilters(record, options.regime ?? "all", options.trend ?? "all");
    });
  return { ...summarize(records), firstYear, lastYear, complete: history.asOf >= Date.UTC(lastYear + 1, 0, 1),
    available: records.length >= 5, observations: records.reverse() };
}

export function researchAdmission(comparison, baseline, stability) {
  const reasons = [];
  if (comparison.samples < 5) reasons.push("comparison_insufficient");
  else {
    if (comparison.successRate < 60) reasons.push("comparison_success");
    if (comparison.median <= 0) reasons.push("comparison_median");
  }
  const advantage = baseline.years >= 5 ? baseline.advantage : null;
  if (advantage == null) reasons.push("baseline_insufficient");
  else if (advantage <= 0) reasons.push("advantage");
  if (stability == null) reasons.push("stability_not_evaluated");
  else if (stability.valid < 24) reasons.push("stability_insufficient");
  else if (stability.stable / stability.valid < 0.7) reasons.push("unstable");
  return { eligible: reasons.length === 0, advantage, reasons };
}

export function compareResearchCandidates(a, b) {
  return Number(b.admission.eligible) - Number(a.admission.eligible) ||
    (b.ranking ?? -Infinity) - (a.ranking ?? -Infinity) ||
    (b.selection.worst ?? -Infinity) - (a.selection.worst ?? -Infinity) ||
    a.ticker.localeCompare(b.ticker) || a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays;
}

export function groupResearchZones(rows) {
  const byTicker = new Map();
  for (const row of rows) {
    if (!byTicker.has(row.ticker)) byTicker.set(row.ticker, []);
    byTicker.get(row.ticker).push(row);
  }
  const zones = [];
  for (const windows of byTicker.values()) {
    windows.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
    let zone = null;
    for (const row of windows) {
      if (!zone || parseCalendarDate(row.startDate) > parseCalendarDate(zone.endDate) + DAY) {
        zone = { startDate: row.startDate, endDate: row.endDate, windows: [] };
        zones.push(zone);
      }
      if (row.endDate > zone.endDate) zone.endDate = row.endDate;
      zone.windows.push(row);
    }
  }
  for (const zone of zones) {
    zone.windows.sort(compareResearchCandidates);
    zone.representative = zone.windows[0];
  }
  return zones.sort((a, b) => compareResearchCandidates(a.representative, b.representative));
}

export function researchCorrelation(history) {
  const benchmark = new Map(history.benchmark.map((point) => [point.time, point.price]));
  const common = history.prices.filter((point) => benchmark.has(point.time)).slice(-253);
  const samples = Math.max(0, common.length - 1);
  if (samples < 252) return { value: null, samples, lastDate: common.length ? calendarDate(common.at(-1).time) : null };
  const pairs = common.slice(1).map((point, index) => [
    point.price / common[index].price - 1,
    benchmark.get(point.time) / benchmark.get(common[index].time) - 1,
  ]);
  const meanA = pairs.reduce((sum, pair) => sum + pair[0], 0) / samples;
  const meanB = pairs.reduce((sum, pair) => sum + pair[1], 0) / samples;
  let numerator = 0;
  let varianceA = 0;
  let varianceB = 0;
  for (const [a, b] of pairs) {
    numerator += (a - meanA) * (b - meanB);
    varianceA += (a - meanA) ** 2;
    varianceB += (b - meanB) ** 2;
  }
  return { value: varianceA && varianceB ? numerator / Math.sqrt(varianceA * varianceB) : null, samples, lastDate: calendarDate(common.at(-1).time) };
}

export function researchFilteredSummary(records, options = {}) {
  return summarize(records.filter((record) => matchesFilters(record, options.regime ?? "all", options.trend ?? "all")));
}

export function researchYearAudit(history, result, comparison, finalCheck, allHistory, options = {}) {
  const start = parseCalendarDate(result.startDate);
  const end = parseCalendarDate(result.endDate);
  const offset = new Date(end).getUTCFullYear() - new Date(start).getUTCFullYear();
  const splitYear = options.referenceYear;
  const firstYear = splitYear - 29 + offset;
  const lastYear = Math.max(splitYear + 10, new Date(history.asOf).getUTCFullYear() - 1);
  const raw = windowRecords(history, start, end, firstYear - offset - 1, lastYear - offset + 1);
  const selection = result.observations.filter((record) => matchesFilters(record, options.regime ?? "all", options.trend ?? "all"));
  const periods = { selection, comparison: comparison.observations, final: finalCheck.observations, other: allHistory.observations };
  const lastCompleted = new Date(history.asOf).getUTCFullYear() - 1;
  const inception = parseCalendarDate(options.inceptionDate);
  const years = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    const period = year <= splitYear ? "selection" : year <= splitYear + 5 ? "comparison" : year <= splitYear + 10 ? "final" : "other";
    const matching = periods[period].filter((record) => Number(record.exitDate.slice(0, 4)) === year);
    const assigned = period === "other" ? matching : [selection, comparison.observations, finalCheck.observations]
      .flatMap((records) => records.filter((record) => Number(record.exitDate.slice(0, 4)) === year));
    const available = raw.filter((record) => Number(record.exitDate.slice(0, 4)) === year);
    const expectedStart = inYear(start, year - offset);
    const expectedEnd = inYear(end, year);
    let status;
    if (year > lastCompleted) status = "future";
    else if (assigned.length > 1 || available.length > 1) status = "duplicate";
    else if (assigned.length && !matching.length) status = "misassigned";
    else if (matching.length === 1) status = "available";
    else if (available.some((record) => matchesFilters(record, options.regime ?? "all", options.trend ?? "all"))) status = "omitted";
    else if (available.some((record) =>
      !((options.regime ?? "all") !== "all" && record.regime != null && record.regime !== options.regime) &&
      !((options.trend ?? "all") !== "all" && record.trend != null && record.trend !== options.trend) &&
      (((options.regime ?? "all") !== "all" && record.regime == null) ||
       ((options.trend ?? "all") !== "all" && record.trend == null)))) status = "filter_unknown";
    else if (available.length) status = "filtered";
    else if (expectedStart == null || expectedEnd == null) status = "calendar";
    else if (inception != null && expectedStart < inception) status = "before_inception";
    else if (!history.prices.length || expectedEnd < history.prices[0].time || expectedStart > history.prices.at(-1).time) status = "outside_history";
    else status = "missing";
    years.push({ year, period, status, observation: matching[0] || null });
  }
  return { lastCompleted, years, warnings: years.filter((item) => item.period !== "other" && ["missing", "omitted", "duplicate", "misassigned"].includes(item.status)) };
}

export function researchBenchmarkComparison(history, records) {
  const benchmark = new Map(history.benchmark.map((point) => [calendarDate(point.time), point.price]));
  const observations = records.map((record) => {
    const entry = benchmark.get(record.entryDate);
    const exit = benchmark.get(record.exitDate);
    const benchmarkReturn = entry != null && exit != null ? netResearchReturn((exit / entry - 1) * 100, history.costPct ?? 0) : null;
    return { ...record, benchmarkReturn, excessReturn: benchmarkReturn == null ? null : record.returnPct - benchmarkReturn };
  });
  const paired = observations.filter((record) => record.benchmarkReturn != null);
  return {
    samples: paired.length,
    total: observations.length,
    etfAverage: paired.length ? paired.reduce((sum, item) => sum + item.returnPct, 0) / paired.length : null,
    benchmarkAverage: paired.length ? paired.reduce((sum, item) => sum + item.benchmarkReturn, 0) / paired.length : null,
    excessAverage: paired.length ? paired.reduce((sum, item) => sum + item.excessReturn, 0) / paired.length : null,
    outperformRate: paired.length ? paired.filter((item) => item.excessReturn > 0).length * 100 / paired.length : null,
    observations,
  };
}

export function researchFunnel(tickers, reports, failures) {
  const reportMap = new Map(reports.map((report) => [report.ticker, report]));
  const failed = new Set(failures.map((failure) => failure.ticker));
  const counts = { pending: 0, error: 0, invalid: 0, reference: 0, history: 0, success: 0, average: 0, comparison: 0, stability: 0, admitted: 0 };
  for (const ticker of tickers) {
    const report = reportMap.get(ticker);
    let stage;
    if (failed.has(ticker)) stage = "error";
    else if (!report) stage = "pending";
    else if (report.quality?.status === "invalid") stage = "invalid";
    else if (ticker === "SHV" || ticker === "BIL") stage = "reference";
    else if (report.admittedWindows > 0) stage = "admitted";
    else if (report.comparisonPassedWindows > 0) stage = "stability";
    else if (report.qualifyingWindows > 0) stage = "comparison";
    else if (report.successWindows > 0) stage = "average";
    else if (report.eligibleWindows > 0) stage = "success";
    else stage = "history";
    counts[stage] += 1;
  }
  return counts;
}

export function researchRealizedWindow(history, startDate, endDate) {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (start == null || end == null || end <= start || end >= history.asOf) throw new Error("Finestra non ancora completata o non valida");
  const entry = history.prices[lowerBound(history.prices, start)];
  const exit = history.prices[lowerBound(history.prices, end + DAY) - 1];
  if (!entry || !exit || entry.time > start + 7 * DAY || exit.time < end - 7 * DAY || exit.time <= entry.time) {
    throw new Error("Sedute rettificate di ingresso o uscita non disponibili");
  }
  return { entryDate: calendarDate(entry.time), exitDate: calendarDate(exit.time), returnPct: netResearchReturn((exit.price / entry.price - 1) * 100, history.costPct ?? 0) };
}

export function researchStability(history, result, options = {}) {
  const start = parseCalendarDate(result.startDate);
  const end = parseCalendarDate(result.endDate);
  let valid = 0;
  let stable = 0;
  for (let entryShift = -3; entryShift <= 3; entryShift += 1) {
    for (let exitShift = -3; exitShift <= 3; exitShift += 1) {
      if ((!entryShift && !exitShift) || start + entryShift * DAY >= end + exitShift * DAY) continue;
      const variant = evaluateResearchWindow(history, calendarDate(start + entryShift * DAY), calendarDate(end + exitShift * DAY), options);
      if (variant.score == null) continue;
      valid += 1;
      if (variant.score >= result.score - 10 && (options.mode !== "search" || variant.score >= options.minSuccess) &&
          meetsResearchAverageThreshold(variant, options.minAverage)) stable += 1;
    }
  }
  return { valid, stable };
}

const baselineIndexes = new WeakMap();

function baselineIndex(history) {
  const existing = baselineIndexes.get(history.prices);
  if (existing) return existing;
  const prices = history.prices;
  const sums = [0];
  const gaps = [0];
  for (let index = 1; index < prices.length; index += 1) {
    sums[index] = sums[index - 1] + Math.log(prices[index].price / prices[index - 1].price);
    gaps[index] = gaps[index - 1] + Number(prices[index].time - prices[index - 1].time > 7 * DAY);
  }
  const missing = (history.missingAdjustedDates || []).map(parseCalendarDate).filter(Number.isFinite).sort((a, b) => a - b);
  const index = { sums, gaps, missing, years: new Map() };
  baselineIndexes.set(prices, index);
  return index;
}

function completeYear(history, index, year) {
  if (Date.UTC(year + 1, 0, 1) > history.asOf) return null;
  if (index.years.has(year)) return index.years.get(year);
  const first = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const from = lowerBound(history.prices, first);
  const to = lowerBound(history.prices, end);
  const missing = index.missing.some((time) => time >= first && time < end);
  const valid = from > 0 && to > from &&
    first - history.prices[from - 1].time <= 7 * DAY &&
    end - history.prices[to - 1].time <= 7 * DAY &&
    index.gaps[to - 1] === index.gaps[from - 1] && !missing;
  const value = valid ? { from, to } : null;
  index.years.set(year, value);
  return value;
}

export function researchBaseline(history, result, options = {}) {
  const horizon = [...RESEARCH_YEARS].reverse().find((year) => result.periods[year].sufficient);
  const empty = { horizon: horizon ?? null, years: 0, windowDaily: null, restDaily: null, advantage: null };
  if (!horizon) return empty;
  const cutoff = Math.min(history.asOf, Date.UTC(options.referenceYear + 1, 0, 1));
  const bounded = { ...history, asOf: cutoff };
  const index = baselineIndex(bounded);
  const selected = result.observations.filter((record) => record.year >= options.referenceYear - horizon + 1 &&
    matchesFilters(record, options.regime ?? "all", options.trend ?? "all"));
  const pairs = [];
  for (const sample of selected) {
    const entry = parseCalendarDate(sample.entryDate);
    const exit = parseCalendarDate(sample.exitDate);
    const firstYear = new Date(entry).getUTCFullYear();
    const lastYear = new Date(exit).getUTCFullYear();
    const from = lowerBound(history.prices, entry + DAY);
    const to = lowerBound(history.prices, exit + DAY);
    const count = to - from;
    if (!count) continue;
    let total = 0;
    let totalCount = 0;
    let complete = true;
    for (let year = firstYear; year <= lastYear; year += 1) {
      const interval = completeYear(bounded, index, year);
      if (!interval) { complete = false; break; }
      total += index.sums[interval.to - 1] - index.sums[interval.from - 1];
      totalCount += interval.to - interval.from;
    }
    if (!complete || totalCount <= count) continue;
    const windowSum = index.sums[to - 1] - index.sums[from - 1];
    const windowDaily = (windowSum + Math.log1p(-(history.costPct ?? 0) / 100)) * 100 / count;
    const restDaily = (total - windowSum) * 100 / (totalCount - count);
    pairs.push({ windowDaily, restDaily });
  }
  if (!pairs.length) return empty;
  const windowDaily = pairs.reduce((sum, pair) => sum + pair.windowDaily, 0) / pairs.length;
  const restDaily = pairs.reduce((sum, pair) => sum + pair.restDaily, 0) / pairs.length;
  return { horizon, years: pairs.length, windowDaily, restDaily, advantage: windowDaily - restDaily };
}

export function researchCurrentContext(history, result) {
  const price = history.prices.at(-1);
  const prior = history.prices.at(-21);
  const benchmark = history.benchmark.at(-1);
  const currentTrend = price && prior && history.asOf - price.time <= 7 * DAY && price.time - prior.time <= 45 * DAY
    ? (price.price > prior.price ? "up" : "down") : null;
  const currentRegime = benchmark && history.asOf - benchmark.time <= 7 * DAY ? benchmark.regime : null;
  const similar = currentTrend && currentRegime
    ? result.observations.filter((record) => record.trend === currentTrend && record.regime === currentRegime) : [];
  return { trend: currentTrend, regime: currentRegime, priceDate: price ? calendarDate(price.time) : null,
    benchmarkDate: benchmark ? calendarDate(benchmark.time) : null, similar: summarize(similar) };
}

export function addResearchPaths(history, result) {
  const start = parseCalendarDate(result.startDate);
  return {
    ...result,
    observations: result.observations.map((record) => {
      const historicalStart = inYear(start, record.year);
      const entryIndex = lowerBound(history.prices, parseCalendarDate(record.entryDate));
      const exitIndex = lowerBound(history.prices, parseCalendarDate(record.exitDate) + DAY);
      const entryPrice = history.prices[entryIndex].price;
      return {
        ...record,
        path: history.prices.slice(entryIndex, exitIndex).map((point) => ({
          day: (point.time - historicalStart) / DAY,
          returnPct: netResearchReturn((point.price / entryPrice - 1) * 100, history.costPct ?? 0),
        })),
      };
    }),
  };
}

export function meetsResearchAverageThreshold(result, minAverage = null) {
  if (minAverage == null) return true;
  if (!Number.isFinite(minAverage)) throw new Error("Soglia di rendimento medio non valida");
  const eligible = RESEARCH_YEARS.map((years) => result.periods[years]).filter((stats) => stats.sufficient);
  return eligible.length > 0 && eligible.every((stats) => stats.average >= minAverage || Math.abs(stats.average - minAverage) < 1e-10);
}

export function searchResearchWindows(history, startDate, endDate, options = {}) {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (start == null || end == null || end <= start || end - start > 93 * DAY) {
    throw new Error("La ricerca richiede un intervallo valido di massimo 93 giorni");
  }
  const minSuccess = options.minSuccess ?? 60;
  if (!Number.isFinite(minSuccess) || minSuccess < 0 || minSuccess > 100) throw new Error("Soglia di successo non valida");
  if (options.minAverage != null && !Number.isFinite(options.minAverage)) throw new Error("Soglia di rendimento medio non valida");
  const results = [];
  let eligibleWindows = 0;
  let successWindows = 0;
  for (let first = start; first + 5 * DAY <= end; first += DAY) {
    for (let duration = 5; duration <= 60 && first + duration * DAY <= end; duration += 5) {
      const result = evaluateResearchWindow(history, calendarDate(first), calendarDate(first + duration * DAY), options);
      if (result.score != null) eligibleWindows += 1;
      if (result.score != null && result.score >= minSuccess) successWindows += 1;
      if (result.score != null && result.score >= minSuccess && meetsResearchAverageThreshold(result, options.minAverage)) {
        results.push(options.referenceYear == null ? result : { ...result, ranking: researchRanking(result) });
      }
    }
  }
  results.sort((a, b) => (options.referenceYear == null ? b.score - a.score : b.ranking - a.ranking) ||
    a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays);
  const limit = options.resultLimit === null ? results.length : options.resultLimit ?? 5;
  return { results: results.slice(0, limit), qualifyingWindows: results.length, eligibleWindows, successWindows };
}

export function researchWalkForward(history, start, end, options) {
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  if (first == null || last == null || last <= first || !Number.isInteger(options.referenceYear)) throw new Error("Parametri walk-forward non validi");
  const offset = new Date(last).getUTCFullYear() - new Date(first).getUTCFullYear();
  const finalYear = new Date(history.asOf).getUTCFullYear() - 1;
  const firstPriceYear = history.prices.length ? new Date(history.prices[0].time).getUTCFullYear() : finalYear + 1;
  const trainingStartYear = Math.max(options.referenceYear - 29, firstPriceYear + 1);
  const years = [];
  for (let year = options.referenceYear + 1; year <= finalYear; year += 1) {
    const trainingYear = year - 1 - offset;
    const trainingHistory = { ...history, asOf: Math.min(history.asOf, Date.UTC(trainingYear + 1, 0, 1)) };
    const expected = trainingYear - trainingStartYear + 1;
    const candidates = [];
    function consider(candidateStart, candidateEnd) {
      if (expected < 10) return;
      const available = windowRecords(trainingHistory, candidateStart, candidateEnd, trainingStartYear, trainingYear);
      const selectedRecords = available.filter((record) => matchesFilters(record, options.regime ?? "all", options.trend ?? "all"));
      if (available.length < Math.ceil(expected * (options.coverage ?? 80) / 100) || selectedRecords.length < 5) return;
      const stats = summarize(selectedRecords);
      if (options.mode === "search" && stats.successRate < (options.minSuccess ?? 60)) return;
      if (options.minAverage != null && stats.average < options.minAverage && Math.abs(stats.average - options.minAverage) >= 1e-10) return;
      const periods = Object.fromEntries(RESEARCH_YEARS.map((horizon) => [horizon, { sufficient: false }]));
      periods[10] = { ...stats, sufficient: true };
      candidates.push({ startDate: calendarDate(candidateStart), endDate: calendarDate(candidateEnd),
        durationDays: (candidateEnd - candidateStart) / DAY, trainingSamples: stats.samples, ranking: researchRanking({ periods }) });
    }
    if (options.mode === "exact") consider(first, last);
    else {
      if (last - first > 93 * DAY) throw new Error("Intervallo walk-forward troppo lungo");
      for (let startTime = first; startTime + 5 * DAY <= last; startTime += DAY) {
        for (let duration = 5; duration <= 60 && startTime + duration * DAY <= last; duration += 5) consider(startTime, startTime + duration * DAY);
      }
    }
    candidates.sort((a, b) => b.ranking - a.ranking || a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays);
    const selected = candidates[0];
    if (!selected) {
      years.push({ year, trainingYear, reason: "no_selection" });
      continue;
    }
    const check = researchPeriod(history, selected, year, year, options);
    const observation = check.observations[0];
    years.push(observation ? { ...observation, entryYear: observation.year, year, trainingYear, trainingSamples: selected.trainingSamples, startDate: selected.startDate, endDate: selected.endDate } :
      { year, trainingYear, trainingSamples: selected.trainingSamples, startDate: selected.startDate, endDate: selected.endDate, reason: "missing" });
  }
  const completed = years.filter((item) => Number.isFinite(item.returnPct));
  let cumulative = 1;
  for (const item of completed) {
    cumulative *= 1 + item.returnPct / 100;
    item.cumulativePct = (cumulative - 1) * 100;
  }
  return { ...summarize(completed), trainingStartYear, years, cumulativePct: completed.length && completed.length === years.length ? (cumulative - 1) * 100 : null };
}

function researchCandidateAnalysis(history, start, end, options) {
  let analysis;
  if (options.mode === "exact") {
    const result = evaluateResearchWindow(history, start, end, options);
    const passesAverage = meetsResearchAverageThreshold(result, options.minAverage);
    analysis = { eligibleWindows: Number(result.score != null), successWindows: Number(result.score != null),
      qualifyingWindows: Number(passesAverage && result.score != null),
      results: passesAverage ? [{ ...result, ranking: researchRanking(result) }] : [] };
  } else {
    analysis = searchResearchWindows(history, start, end, options);
  }
  return analysis;
}

function researchCandidate(history, result, options, ticker) {
  const selection = researchFilteredSummary(result.observations, options);
  const baseline = researchBaseline(history, result, options);
  const preliminary = researchAdmission(selection, baseline, null);
  const stability = preliminary.reasons.every((reason) => reason === "stability_not_evaluated")
    ? researchStability(history, result, options) : null;
  return { ticker, ...result, selection, baseline, stability, admission: researchAdmission(selection, baseline, stability) };
}

export function researchCandidateZones(history, start, end, options, ticker) {
  const analysis = researchCandidateAnalysis(history, start, end, options);
  const candidates = analysis.results.map((result) => researchCandidate(history, result, options, ticker));
  return { analysis, candidates, zones: groupResearchZones(candidates) };
}

export function researchBestCandidate(history, start, end, options, ticker) {
  const cutoff = Date.UTC(options.referenceYear + 1, 0, 1);
  if (researchSeriesQuality(history.prices.filter((point) => point.time < cutoff)).status === "invalid") return null;
  const analysis = researchCandidateAnalysis(history, start, end, { ...options, resultLimit: null });
  analysis.results.sort((a, b) => (b.ranking ?? -Infinity) - (a.ranking ?? -Infinity) ||
    (researchFilteredSummary(b.observations, options).worst ?? -Infinity) - (researchFilteredSummary(a.observations, options).worst ?? -Infinity) ||
    a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays);
  for (const result of analysis.results) {
    const candidate = researchCandidate(history, result, options, ticker);
    if (candidate.admission.eligible) return candidate;
  }
  return null;
}

export function rotateResearchReturns(history, random = Math.random) {
  const prices = history.prices;
  if (prices.length < 2) throw new Error("Storico insufficiente per la permutazione");
  if ((history.missingAdjustedDates || []).length || prices.some((point, index) => index > 0 && point.time - prices[index - 1].time > 7 * DAY)) {
    throw new Error("Permutazione non disponibile: quotazioni rettificate mancanti o intervalli superiori a sette giorni");
  }
  const groups = new Map();
  for (let index = 1; index < prices.length; index += 1) {
    const year = new Date(prices[index].time).getUTCFullYear();
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(Math.log(prices[index].price / prices[index - 1].price));
  }
  const rotated = new Map();
  for (const [year, returns] of groups) {
    const draw = random();
    if (!(draw >= 0 && draw < 1)) throw new Error("Generatore casuale non valido");
    const shift = Math.floor(draw * returns.length);
    rotated.set(year, returns.map((_, index) => returns[(index + shift) % returns.length]));
  }
  const offsets = new Map();
  const transformed = [{ ...prices[0] }];
  for (let index = 1; index < prices.length; index += 1) {
    const year = new Date(prices[index].time).getUTCFullYear();
    const offset = offsets.get(year) ?? 0;
    const price = transformed[index - 1].price * Math.exp(rotated.get(year)[offset]);
    if (!Number.isFinite(price) || price <= 0) throw new Error("Serie permutata non valida");
    transformed.push({ ...prices[index], price });
    offsets.set(year, offset + 1);
  }
  return { ...history, prices: transformed };
}

export function researchPermutation(history, start, end, options, ticker, { iterations = 1000, random = Math.random, onProgress = null } = {}) {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10000) throw new Error("Numero di permutazioni non valido");
  if (!Number.isInteger(options.referenceYear) || history.asOf > Date.UTC(options.referenceYear + 1, 0, 1) ||
      history.prices.some((point) => point.time >= history.asOf) || history.benchmark.some((point) => point.time >= history.asOf)) {
    throw new Error("La permutazione richiede esclusivamente dati di scelta");
  }
  const actual = researchBestCandidate(history, start, end, options, ticker);
  if (!actual) throw new Error("Nessuna finestra ammessa per il test di permutazione");
  let extreme = 0;
  const maxScores = [];
  for (let index = 0; index < iterations; index += 1) {
    const shuffled = rotateResearchReturns(history, random);
    const best = researchBestCandidate(shuffled, start, end, options, ticker);
    const score = best?.ranking ?? null;
    maxScores.push(score);
    if (score != null && score >= actual.ranking) extreme += 1;
    if (onProgress && ((index + 1) % 10 === 0 || index + 1 === iterations)) onProgress(index + 1, iterations);
  }
  return { iterations, extreme, pValue: (1 + extreme) / (1 + iterations), bestScore: actual.ranking, maxScores,
    startDate: actual.startDate, endDate: actual.endDate };
}

export function researchAnnualCurve(history, referenceYear, detrend = false) {
  if (!Number.isInteger(referenceYear)) throw new Error("Anno di scelta non valido");
  const bounded = { ...history, asOf: Math.min(history.asOf, Date.UTC(referenceYear + 1, 0, 1)) };
  const index = baselineIndex(bounded);
  const series = [];
  for (let year = referenceYear - 29; year <= referenceYear; year += 1) {
    const interval = completeYear(bounded, index, year);
    if (!interval) continue;
    const daily = Array(365).fill(0);
    for (let position = interval.from; position < interval.to; position += 1) {
      const date = new Date(history.prices[position].time);
      const day = (Date.UTC(2001, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(2001, 0, 1)) / DAY;
      daily[day] += Math.log(history.prices[position].price / history.prices[position - 1].price);
    }
    const trend = detrend ? daily.reduce((sum, value) => sum + value, 0) / 365 : 0;
    let cumulative = 0;
    series.push({ year, daily: daily.map((value) => value - trend), points: daily.map((value, day) => {
      cumulative += value - trend;
      return { day: day + 1, returnPct: Math.expm1(cumulative) * 100 };
    }) });
  }
  if (!series.length) return { years: [], mean: [] };
  let cumulative = 0;
  const mean = Array.from({ length: 365 }, (_, day) => {
    cumulative += series.reduce((sum, year) => sum + year.daily[day], 0) / series.length;
    return { day: day + 1, returnPct: Math.expm1(cumulative) * 100 };
  });
  return { years: series.map(({ year, points }) => ({ year, points })), mean };
}

export function researchRangeSensitivity(history, start, end, options, ticker, originalZones) {
  if (options.mode !== "search") throw new Error("Sensibilità disponibile solo per la ricerca");
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  if (first == null || last == null) throw new Error("Intervallo di ricerca non valido");
  const results = originalZones.map((zone) => ({ zoneStart: zone.startDate, zoneEnd: zone.endDate, variants: [] }));
  for (const shift of [-3, -2, -1, 1, 2, 3]) {
    const from = calendarDate(first + shift * DAY);
    const to = calendarDate(last + shift * DAY);
    const { zones } = researchCandidateZones(history, from, to, options, ticker);
    for (const result of results) {
      const zone = zones.find((candidate) => candidate.startDate <= result.zoneEnd && candidate.endDate >= result.zoneStart);
      const representative = zone?.representative;
      result.variants.push({
        shift, from, to, admitted: representative?.admission.eligible ?? false,
        reasons: representative ? representative.admission.reasons : ["no_overlapping_zone"],
        zoneStart: zone?.startDate ?? null, zoneEnd: zone?.endDate ?? null,
        startDate: representative?.startDate ?? null, endDate: representative?.endDate ?? null,
        advantage: representative?.admission.advantage ?? null,
        successRate: representative?.selection.successRate ?? null,
        samples: representative?.selection.samples ?? null,
      });
    }
  }
  return results.map((result) => {
    const values = result.variants.map((variant) => variant.advantage).filter(Number.isFinite);
    return { ...result, admitted: result.variants.filter((variant) => variant.admitted).length,
      minAdvantage: values.length ? Math.min(...values) : null,
      maxAdvantage: values.length ? Math.max(...values) : null };
  });
}
