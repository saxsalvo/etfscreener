import { NextResponse } from "next/server";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { cacheGet, cacheSet } from "../../../lib/cache";
import { yahooFinance, withTimeout, NO_VALIDATE } from "../../../lib/yahoo";
import { addResearchPaths, evaluateResearchWindow, parseCalendarDate, prepareResearchHistory, searchResearchWindows } from "../../../lib/seasonality-research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86400000;
const CACHE_MS = 60 * 60 * 1000;

async function benchmarkHistory(period1, today) {
  const key = `season-research-spy:${today}`;
  const cached = cacheGet(key, CACHE_MS);
  if (cached) return cached;
  if (!globalThis.__seasonResearchBenchmark) {
    globalThis.__seasonResearchBenchmark = (async () => {
      try {
        const chart = await withTimeout(yahooFinance.chart("SPY", { period1, interval: "1d", return: "array" }, NO_VALIDATE), 25000, "storico SPY");
        if (!chart?.quotes?.length) throw new Error("Storico SPY vuoto");
        return cacheSet(key, chart.quotes);
      } finally {
        globalThis.__seasonResearchBenchmark = null;
      }
    })();
  }
  return globalThis.__seasonResearchBenchmark;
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
  const today = new Date().toISOString().slice(0, 10);
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  const now = parseCalendarDate(today);

  if (!ALL_FAMOUS_ETF_TICKERS.includes(ticker)) return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  if (!["exact", "search"].includes(mode) || !["all", "bull", "bear"].includes(regime) || !["all", "up", "down"].includes(trend) ||
      first == null || last == null || first <= now || last <= first || last > now + 366 * DAY ||
      (mode === "search" && last - first > 93 * DAY) ||
      !Number.isFinite(coverage) || coverage < 50 || coverage > 100 ||
      !Number.isFinite(minSuccess) || minSuccess < 0 || minSuccess > 100) {
    return NextResponse.json({ error: "Parametri non validi: date future entro un anno, intervallo di ricerca massimo 93 giorni e soglie valide." }, { status: 400 });
  }

  try {
    const period1 = new Date(now);
    period1.setUTCFullYear(period1.getUTCFullYear() - 32);
    const [chartResult, benchmarkResult] = await Promise.allSettled([
      withTimeout(yahooFinance.chart(ticker, { period1, interval: "1d", return: "array" }, NO_VALIDATE), 25000, `storico ${ticker}`),
      benchmarkHistory(period1, today),
    ]);
    if (chartResult.status === "rejected") throw chartResult.reason;
    if (!chartResult.value?.quotes?.length) throw new Error(`Storico ${ticker} vuoto`);
    let benchmarkError = benchmarkResult.status === "rejected" ? String(benchmarkResult.reason?.message || benchmarkResult.reason) : null;
    const history = prepareResearchHistory(chartResult.value.quotes, benchmarkResult.status === "fulfilled" ? benchmarkResult.value : [], today);
    if (!history.prices.length) throw new Error(`Nessun prezzo storico valido per ${ticker}`);
    if (!benchmarkError && history.benchmark.length < 200) benchmarkError = "Storico SPY insufficiente per SMA200";
    const options = { regime, trend, coverage, minSuccess };
    const analysis = mode === "exact"
      ? { results: [evaluateResearchWindow(history, start, end, options)] }
      : searchResearchWindows(history, start, end, options);
    return NextResponse.json({
      ticker,
      name: chartResult.value.meta?.longName || chartResult.value.meta?.shortName || null,
      asOf: today,
      fetchedAt: new Date().toISOString(),
      firstPriceDate: new Date(history.prices[0].time).toISOString().slice(0, 10),
      lastPriceDate: new Date(history.prices.at(-1).time).toISOString().slice(0, 10),
      benchmarkError,
      ...analysis,
      results: analysis.results.map((result) => addResearchPaths(history, result)),
    });
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
