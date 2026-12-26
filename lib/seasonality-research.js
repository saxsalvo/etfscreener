const DAY = 86400000;
export const RESEARCH_YEARS = [10, 15, 20, 30];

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
  for (const quote of quotes) {
    if (quote.date == null) continue;
    const date = new Date(quote.date);
    const price = quote.close ?? quote.adjclose;
    if (!Number.isFinite(date.getTime()) || !Number.isFinite(price) || price <= 0) continue;
    const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    if (time < asOf) byDay.set(time, { time, price });
  }
  return [...byDay.values()].sort((a, b) => a.time - b.time);
}

export function prepareResearchHistory(quotes, benchmarkQuotes, asOfDate) {
  const asOf = parseCalendarDate(asOfDate);
  if (asOf == null) throw new Error("Data di riferimento non valida");
  const prices = normalizeQuotes(quotes, asOf);
  const benchmark = normalizeQuotes(benchmarkQuotes, asOf);
  let total = 0;
  for (let i = 0; i < benchmark.length; i += 1) {
    total += benchmark[i].price;
    if (i >= 200) total -= benchmark[i - 200].price;
    benchmark[i].regime = i >= 199 ? (benchmark[i].price >= total / 200 ? "bull" : "bear") : null;
  }
  return { prices, benchmark, asOf };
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

export function evaluateResearchWindow(history, startDate, endDate, { regime = "all", trend = "all", coverage = 80 } = {}) {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (start == null || end == null || end <= start) throw new Error("Intervallo stagionale non valido");
  if (!["all", "bull", "bear"].includes(regime) || !["all", "up", "down"].includes(trend) || !Number.isFinite(coverage) || coverage < 50 || coverage > 100) {
    throw new Error("Parametri stagionali non validi");
  }
  const startYear = new Date(start).getUTCFullYear();
  const yearOffset = new Date(end).getUTCFullYear() - startYear;
  const records = [];
  for (let year = startYear - 30; year < startYear; year += 1) {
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

  const periods = {};
  for (const years of RESEARCH_YEARS) {
    const available = records.filter((record) => record.year >= startYear - years);
    const selected = available.filter((record) =>
      (regime === "all" || record.regime === regime) && (trend === "all" || record.trend === trend));
    const stats = summarize(selected);
    periods[years] = {
      ...stats,
      available: available.length,
      required: Math.ceil(years * coverage / 100),
      sufficient: available.length >= Math.ceil(years * coverage / 100) && selected.length >= 5,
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

export function searchResearchWindows(history, startDate, endDate, options = {}) {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  if (start == null || end == null || end <= start || end - start > 93 * DAY) {
    throw new Error("La ricerca richiede un intervallo valido di massimo 93 giorni");
  }
  const minSuccess = options.minSuccess ?? 60;
  if (!Number.isFinite(minSuccess) || minSuccess < 0 || minSuccess > 100) throw new Error("Soglia di successo non valida");
  const results = [];
  let eligibleWindows = 0;
  for (let first = start; first + 5 * DAY <= end; first += DAY) {
    for (let duration = 5; duration <= 60 && first + duration * DAY <= end; duration += 5) {
      const result = evaluateResearchWindow(history, calendarDate(first), calendarDate(first + duration * DAY), options);
      if (result.score != null) eligibleWindows += 1;
      if (result.score != null && result.score >= minSuccess) results.push(result);
    }
  }
  results.sort((a, b) => b.score - a.score || a.startDate.localeCompare(b.startDate) || a.durationDays - b.durationDays);
  return { results: results.slice(0, 5), qualifyingWindows: results.length, eligibleWindows };
}
