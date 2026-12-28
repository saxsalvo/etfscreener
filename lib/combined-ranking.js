import { convertPrice } from "./market-history.js";
import { getTickerCategories } from "./etfs.js";
import { screenerGroup, trendStrength } from "./screener-presentation.js";
import { computeRsi, computeSma, relativeVolume, rollingDrawdown, standardDeviation } from "./technical-metrics.js";

const DAY = 86400000;
const BENCHMARKS = { equity: "VT", bonds: "BND", gold: "GLD" };

export class CombinedDataError extends Error {
  constructor(code, detail = "") {
    super(detail || code);
    this.code = code;
  }
}

export function combinedBenchmark(ticker, categories) {
  return BENCHMARKS[screenerGroup({ ticker, categories })] ?? null;
}

function day(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : null;
}

function recentPrices(history, asOf) {
  if (!Array.isArray(history?.prices)) throw new CombinedDataError("invalid_history");
  const prices = history.prices.filter((point) => {
    if (day(point?.date) == null) throw new CombinedDataError("invalid_history");
    return point.date < asOf;
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (prices.some((point, index) => index > 0 && point.date === prices[index - 1].date)) {
    throw new CombinedDataError("invalid_history");
  }
  return prices;
}

function usable(point) {
  return Number.isFinite(point?.adjustedPrice) && point.adjustedPrice > 0;
}

function clamp(value) {
  return Math.max(0, Math.min(100, value));
}

export function combinedMarketContext(history, benchmark, rates, asOf, today) {
  const reference = day(asOf);
  const currentDay = day(today);
  if (reference == null || currentDay == null || reference > currentDay) throw new CombinedDataError("invalid_date");
  if (currentDay - reference > 7 * DAY) throw new CombinedDataError("stale");
  if (!Array.isArray(rates)) throw new CombinedDataError("exchange_rate");
  for (const item of [history, benchmark]) {
    const fetched = day(item?.archive?.fetchedAt?.slice(0, 10));
    if (fetched == null || fetched > currentDay || currentDay - fetched > 7 * DAY) throw new CombinedDataError("stale");
  }

  const assetPrices = recentPrices(history, asOf);
  const benchmarkPrices = recentPrices(benchmark, asOf);
  if (!assetPrices.length || !benchmarkPrices.length) throw new CombinedDataError("insufficient_history");
  if (!usable(assetPrices.at(-1)) || !usable(benchmarkPrices.at(-1))) throw new CombinedDataError("missing_adjusted");
  const benchmarkByDate = new Map(benchmarkPrices.map((point) => [point.date, point]));
  const common = assetPrices.filter((point) => benchmarkByDate.has(point.date));
  if (common.length < 64) throw new CombinedDataError("insufficient_common");
  const end = common.at(-1).date;
  if (currentDay - day(end) > 7 * DAY || day(assetPrices.at(-1).date) - day(end) > 7 * DAY ||
      day(benchmarkPrices.at(-1).date) - day(end) > 7 * DAY) throw new CombinedDataError("stale");
  const assetWindow = assetPrices.filter((point) => point.date <= end).slice(-252);
  if (assetWindow.length < 252) throw new CombinedDataError("insufficient_history");
  const first = common.at(-64).date;
  if (assetWindow.some((point) => !usable(point)) ||
      assetPrices.some((point) => point.date >= first && point.date <= end && !usable(point)) ||
      benchmarkPrices.some((point) => point.date >= first && point.date <= end && !usable(point))) {
    throw new CombinedDataError("missing_adjusted");
  }

  let converted;
  let firstAsset;
  let firstBenchmark;
  let lastBenchmark;
  try {
    converted = assetWindow.map((point) => convertPrice(point.adjustedPrice, point.date, history.currency, "EUR", rates));
    firstAsset = convertPrice(common.at(-64).adjustedPrice, first, history.currency, "EUR", rates);
    firstBenchmark = convertPrice(benchmarkByDate.get(first).adjustedPrice, first, benchmark.currency, "EUR", rates);
    lastBenchmark = convertPrice(benchmarkByDate.get(end).adjustedPrice, end, benchmark.currency, "EUR", rates);
  } catch (error) {
    throw new CombinedDataError("exchange_rate", error.message);
  }
  if (![...converted, firstAsset, firstBenchmark, lastBenchmark].every((value) => Number.isFinite(value) && value > 0)) {
    throw new CombinedDataError("invalid_history");
  }
  const current = converted.at(-1);
  const relative = ((current / firstAsset) - (lastBenchmark / firstBenchmark)) * 100;
  const daily = converted.slice(-20).slice(1).map((value, index) => (value / converted[converted.length - 20 + index] - 1) * 100);
  const volatility = standardDeviation(daily) * Math.sqrt(252);
  const drawdown = rollingDrawdown(converted);
  const trend = trendStrength({ price: current, sma20: computeSma(converted, 20), sma50: computeSma(converted, 50), sma200: computeSma(converted, 200) });
  if (![relative, volatility, drawdown, trend.score].every(Number.isFinite)) throw new CombinedDataError("invalid_history");
  const volumes = assetWindow.slice(-20).map((point) => point.volume);
  const rvol = volumes.every((value) => Number.isFinite(value) && value >= 0)
    ? relativeVolume(volumes.at(-1), volumes) : null;
  return {
    date: end, startDate: first, benchmark: benchmark.ticker,
    benchmarkArchive: benchmark.archive,
    relative, volatility, drawdown, rsi: computeRsi(converted), rvol,
    scores: {
      relative: clamp(50 + 2.5 * relative),
      trend: trend.score,
      risk: (clamp(100 - 2 * volatility) + clamp(100 + 2 * drawdown)) / 2,
    },
  };
}

export function combinedScore(row, context) {
  if (!row?.admission?.eligible || !Number.isFinite(row.ranking) || row.ranking < 0 || row.ranking > 100 ||
      !["relative", "trend", "risk"].every((key) => Number.isFinite(context?.scores?.[key]) && context.scores[key] >= 0 && context.scores[key] <= 100)) {
    throw new CombinedDataError("insufficient_seasonality");
  }
  return 0.45 * row.ranking + 0.25 * context.scores.relative + 0.15 * context.scores.trend + 0.15 * context.scores.risk;
}

export async function buildCombinedRanking(rows, reports, { fetcher = fetch, signal, today }) {
  const candidates = rows.filter((row) => !row.reference && row.admission?.eligible);
  const reportsByTicker = new Map(reports.map((report) => [report.ticker, report]));
  const tickers = [...new Set(candidates.map((row) => row.ticker))];
  const contexts = new Map();
  const excluded = [];
  const benchmarkRequests = new Map();
  let ratesRequest;
  async function get(url) {
    const response = await fetcher(url, { signal, cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
  }
  function getBenchmark(ticker) {
    if (!benchmarkRequests.has(ticker)) benchmarkRequests.set(ticker, get(`/api/history?ticker=${encodeURIComponent(ticker)}`));
    return benchmarkRequests.get(ticker);
  }
  function getRates() {
    if (!ratesRequest) ratesRequest = get("/api/portfolio-rates");
    return ratesRequest;
  }
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(3, tickers.length) }, async () => {
    while (cursor < tickers.length && !signal?.aborted) {
      const ticker = tickers[cursor++];
      const report = reportsByTicker.get(ticker);
      const benchmarkTicker = combinedBenchmark(ticker, getTickerCategories(ticker));
      try {
        if (!benchmarkTicker) throw new CombinedDataError("no_benchmark");
        if (!Number.isSafeInteger(report?.archive?.id) || report.archive.id <= 0) throw new CombinedDataError("invalid_history");
        const [history, benchmark, fx] = await Promise.all([
          get(`/api/history?ticker=${encodeURIComponent(ticker)}&archiveId=${report.archive.id}`),
          getBenchmark(benchmarkTicker),
          getRates(),
        ]);
        if (history.ticker !== ticker || history.archive?.id !== report.archive.id || benchmark.ticker !== benchmarkTicker) {
          throw new CombinedDataError("invalid_history");
        }
        contexts.set(ticker, combinedMarketContext(history, benchmark, fx?.rates, report.asOf, today));
      } catch (error) {
        if (signal?.aborted || error.name === "AbortError") throw error;
        excluded.push({ ticker, code: error.code || "request_failed", detail: error.message || String(error) });
      }
    }
  }));
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const ranked = [];
  for (const row of candidates) {
    const context = contexts.get(row.ticker);
    if (!context) continue;
    try {
      ranked.push({ row, context, score: combinedScore(row, context) });
    } catch (error) {
      if (!(error instanceof CombinedDataError)) throw error;
      excluded.push({ ticker: row.ticker, startDate: row.startDate, code: error.code, detail: error.message });
    }
  }
  ranked.sort((a, b) => b.score - a.score || a.row.ticker.localeCompare(b.row.ticker) || a.row.startDate.localeCompare(b.row.startDate));
  excluded.sort((a, b) => a.ticker.localeCompare(b.ticker) || (a.startDate || "").localeCompare(b.startDate || ""));
  return { ranked, excluded };
}
