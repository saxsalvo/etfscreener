import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { cacheGet, cacheSet } from "../../../lib/cache";
import { yahooFinance, withTimeout, NO_VALIDATE } from "../../../lib/yahoo";
import { addResearchPaths, evaluateResearchWindow, meetsResearchAverageThreshold, parseCalendarDate, prepareResearchHistory, researchBaseline, researchCurrentContext, researchHoldout, researchRanking, researchRating, researchStability, searchResearchWindows } from "../../../lib/seasonality-research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86400000;
const CACHE_MS = 60 * 60 * 1000;

async function benchmarkHistory(period1, today) {
  const key = `season-research-spy:${today}:${period1.toISOString().slice(0, 10)}`;
  const cached = cacheGet(key, CACHE_MS);
  if (cached) return cached;
  if (!globalThis.__seasonResearchBenchmark) globalThis.__seasonResearchBenchmark = new Map();
  if (!globalThis.__seasonResearchBenchmark.has(key)) {
    const pending = (async () => {
      try {
        const chart = await withTimeout(yahooFinance.chart("SPY", { period1, interval: "1d", return: "array" }, NO_VALIDATE), 25000, "storico SPY");
        if (!chart?.quotes?.length) throw new Error("Storico SPY vuoto");
        return cacheSet(key, chart.quotes);
      } finally {
        globalThis.__seasonResearchBenchmark.delete(key);
      }
    })();
    globalThis.__seasonResearchBenchmark.set(key, pending);
  }
  return globalThis.__seasonResearchBenchmark.get(key);
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const ticker = (params.get("ticker") || "").trim().toUpperCase();
  const start = params.get("start");
  const end = params.get("end");
  const mode = params.get("mode") || "search";
  const regime = params.get("regime") || "all";
  const trend = params.get("trend") || "all";
  const coverage = Number(params.get("coverage") ?? 80);
  const minSuccess = Number(params.get("minSuccess") ?? 60);
  const minAverageParam = params.get("minAverage");
  const minAverage = minAverageParam == null ? null : Number(minAverageParam);
  const today = new Date().toISOString().slice(0, 10);
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  const now = parseCalendarDate(today);
  const splitYear = Number(params.get("splitYear") ?? 2015);

  if (!ALL_FAMOUS_ETF_TICKERS.includes(ticker)) return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  if (!["exact", "search"].includes(mode) || !["all", "bull", "bear"].includes(regime) || !["all", "up", "down"].includes(trend) ||
      first == null || last == null || first <= now || last <= first || last > now + 366 * DAY ||
      (mode === "search" && last - first > 93 * DAY) ||
      !Number.isFinite(coverage) || coverage < 50 || coverage > 100 ||
      !Number.isFinite(minSuccess) || minSuccess < 0 || minSuccess > 100 ||
      !Number.isInteger(splitYear) || splitYear < 1970 || splitYear >= new Date(now).getUTCFullYear() ||
      (minAverageParam != null && (!minAverageParam.trim() || !Number.isFinite(minAverage)))) {
    return NextResponse.json({ error: "Parametri non validi: date future entro un anno, intervallo di ricerca massimo 93 giorni e soglie valide." }, { status: 400 });
  }

  try {
    const period1 = new Date(Date.UTC(splitYear - 31, 0, 1));
    const [chartResult, benchmarkResult] = await Promise.allSettled([
      withTimeout(yahooFinance.chart(ticker, { period1, interval: "1d", return: "array" }, NO_VALIDATE), 25000, `storico ${ticker}`),
      benchmarkHistory(period1, today),
    ]);
    if (chartResult.status === "rejected") throw chartResult.reason;
    if (!chartResult.value?.quotes?.length) throw new Error(`Storico ${ticker} vuoto`);
    let benchmarkError = benchmarkResult.status === "rejected" ? String(benchmarkResult.reason?.message || benchmarkResult.reason) : null;
    const history = prepareResearchHistory(chartResult.value.quotes, benchmarkResult.status === "fulfilled" ? benchmarkResult.value : [], today);
    if (!history.prices.length) throw new Error(`Nessun prezzo di chiusura rettificato valido per ${ticker}`);
    if (!benchmarkError && history.benchmark.length < 200) benchmarkError = "Storico SPY rettificato insufficiente per SMA200";
    const options = { regime, trend, coverage, minSuccess, minAverage, referenceYear: splitYear, mode };
    let analysis;
    if (mode === "exact") {
      const result = evaluateResearchWindow(history, start, end, options);
      analysis = { results: meetsResearchAverageThreshold(result, minAverage) ? [{ ...result, ranking: researchRanking(result) }] : [] };
    } else {
      analysis = searchResearchWindows(history, start, end, options);
    }
    return NextResponse.json({
      ticker,
      name: chartResult.value.meta?.longName || chartResult.value.meta?.shortName || null,
      asOf: today,
      fetchedAt: new Date().toISOString(),
      firstPriceDate: new Date(history.prices[0].time).toISOString().slice(0, 10),
      lastPriceDate: new Date(history.prices.at(-1).time).toISOString().slice(0, 10),
      benchmarkError,
      missingAdjusted: history.missingAdjusted,
      missingBenchmarkAdjusted: history.missingBenchmarkAdjusted,
      splitYear,
      ...analysis,
      results: analysis.results.map((result) => {
        const holdout = researchHoldout(history, result, splitYear, options);
        const stability = result.score == null ? { valid: 0, stable: 0 } : researchStability(history, result, options);
        const baseline = researchBaseline(history, result, options);
        return {
          ...addResearchPaths(history, result),
          holdout,
          stability,
          baseline,
          currentContext: researchCurrentContext(history, result),
          rating: researchRating(result, holdout, stability, baseline),
        };
      }),
    });
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
