const DAY = 86400000;
export const RESEARCH_YEARS = [10, 15, 20, 30];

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
  for (const quote of quotes) {
    if (quote.date == null) continue;
    const date = new Date(quote.date);
    if (!Number.isFinite(date.getTime())) continue;
    const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    if (time >= asOf) continue;
    const price = quote.adjclose;
    if (!Number.isFinite(price) || price <= 0) {
      missingAdjusted += 1;
      continue;
    }
    byDay.set(time, { time, price });
  }
  return { points: [...byDay.values()].sort((a, b) => a.time - b.time), missingAdjusted };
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
  return { prices, benchmark, asOf, missingAdjusted: priceData.missingAdjusted, missingBenchmarkAdjusted: benchmarkData.missingAdjusted };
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
      returnPct: (exit.price / entry.price - 1) * 100,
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

export function researchBaseline(history, result, options = {}) {
  const years = [...RESEARCH_YEARS].reverse().find((year) => result.periods[year].sufficient);
  if (!years) return { horizon: null, years: 0, windows: 0, successRate: null, average: null, sampleSuccessRate: null };
  const referenceYear = options.referenceYear;
  const cutoff = Math.min(history.asOf, Date.UTC(referenceYear + 1, 0, 1));
  const trainingHistory = { ...history, asOf: cutoff };
  const selected = result.observations.filter((record) => record.year >= referenceYear - years + 1 &&
    matchesFilters(record, options.regime ?? "all", options.trend ?? "all"));
  const yearStats = [];
  const matched = [];
  let windows = 0;
  for (const sample of selected) {
    const { year } = sample;
    const records = [];
    const lastStart = Date.UTC(year + 1, 0, 1) - result.durationDays * DAY;
    for (let start = Date.UTC(year, 0, 1); start < lastStart; start += DAY) {
      const samples = windowRecords(trainingHistory, start, start + result.durationDays * DAY, year, year);
      if (samples.length && matchesFilters(samples[0], options.regime ?? "all", options.trend ?? "all")) records.push(samples[0]);
    }
    if (records.length) {
      windows += records.length;
      yearStats.push(summarize(records));
      matched.push(sample);
    }
  }
  return {
    horizon: years,
    years: yearStats.length,
    windows,
    successRate: yearStats.length ? yearStats.reduce((sum, stats) => sum + stats.successRate, 0) / yearStats.length : null,
    average: yearStats.length ? yearStats.reduce((sum, stats) => sum + stats.average, 0) / yearStats.length : null,
    sampleSuccessRate: summarize(matched).successRate,
  };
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

export function researchRating(result, holdout, stability, baseline) {
  if (!holdout.available) return "unavailable";
  const periods = RESEARCH_YEARS.map((years) => result.periods[years]).filter((stats) => stats.sufficient);
  if (!periods.length) return "unavailable";
  const median = Math.min(...periods.map((stats) => stats.median));
  if (result.score < 50 || median < 0 || holdout.successRate < 50 || holdout.median < 0) return "red";
  if (result.score >= 60 && median > 0 && holdout.samples >= 10 && holdout.successRate >= 60 && holdout.median > 0 &&
      baseline.years >= 5 && baseline.sampleSuccessRate > baseline.successRate &&
      stability.valid >= 24 && stability.stable / stability.valid >= 0.7) return "green";
  return "yellow";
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
          returnPct: (point.price / entryPrice - 1) * 100,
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
  for (let first = start; first + 5 * DAY <= end; first += DAY) {
    for (let duration = 5; duration <= 60 && first + duration * DAY <= end; duration += 5) {
      const result = evaluateResearchWindow(history, calendarDate(first), calendarDate(first + duration * DAY), options);
      if (result.score != null) eligibleWindows += 1;
      if (result.score != null && result.score >= minSuccess && meetsResearchAverageThreshold(result, options.minAverage)) {
        results.push(options.referenceYear == null ? result : { ...result, ranking: researchRanking(result) });
      }
    }
  }
  results.sort((a, b) => (options.referenceYear == null ? b.score - a.score : b.ranking - a.ranking) ||
    a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays);
  return { results: results.slice(0, 5), qualifyingWindows: results.length, eligibleWindows };
}
