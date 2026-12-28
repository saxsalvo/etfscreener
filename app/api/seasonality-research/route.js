import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ALL_FAMOUS_ETF_TICKERS } from "../../../lib/etfs";
import { cacheGet, cacheSet } from "../../../lib/cache";
import { yahooFinance, withTimeout, NO_VALIDATE, normalizeDateValue, normalizeExpenseRatio } from "../../../lib/yahoo";
import { addResearchPaths, parseCalendarDate, prepareResearchHistory, researchAdmission, researchBenchmarkComparison, researchCandidateZones, researchCorrelation, researchCurrentContext, researchFilteredSummary, researchPeriod, researchRangeSensitivity, researchSeriesQuality, researchStability, researchWalkForward, researchYearAudit } from "../../../lib/seasonality-research";
import { archivedChart, getPriceSnapshot } from "../../../lib/price-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86400000;
const CACHE_MS = 60 * 60 * 1000;
const SNAPSHOT_MS = 2 * 60 * 60 * 1000;

function snapshots() {
  if (!globalThis.__seasonResearchSnapshots) globalThis.__seasonResearchSnapshots = new Map();
  return globalThis.__seasonResearchSnapshots;
}

function saveSnapshot(snapshot) {
  const store = snapshots();
  const id = randomUUID();
  if (store.size >= 1200) store.delete(store.keys().next().value);
  store.set(id, snapshot);
  const timer = setTimeout(() => store.delete(id), SNAPSHOT_MS);
  timer.unref();
  return id;
}

async function benchmarkHistory(period1, today, requestedId) {
  if (requestedId != null) return getPriceSnapshot("SPY", period1, requestedId);
  const snapshot = await archivedChart("SPY", period1);
  if (!snapshot.chart?.quotes?.length) throw new Error("Storico SPY vuoto");
  return snapshot;
}

async function exchangeRate(today) {
  const key = `season-research-eurusd:${today}`;
  const cached = cacheGet(key, CACHE_MS);
  if (cached) return cached;
  if (!globalThis.__seasonResearchFx) globalThis.__seasonResearchFx = new Map();
  if (!globalThis.__seasonResearchFx.has(key)) {
    const pending = (async () => {
      try {
        const period1 = new Date(parseCalendarDate(today) - 14 * DAY);
        const chart = await withTimeout(yahooFinance.chart("EURUSD=X", { period1, interval: "1d", return: "array" }, NO_VALIDATE), 10000, "cambio EUR/USD");
        const quotes = (chart?.quotes || []).filter((quote) => Number.isFinite(quote.close) && quote.close > 0 && quote.date && new Date(quote.date).getTime() < parseCalendarDate(today));
        quotes.sort((a, b) => new Date(a.date) - new Date(b.date));
        const latest = quotes.at(-1);
        if (!latest) throw new Error("Cambio EUR/USD non disponibile");
        return cacheSet(key, { pair: "EUR/USD", rate: latest.close, date: new Date(latest.date).toISOString().slice(0, 10) });
      } finally {
        globalThis.__seasonResearchFx.delete(key);
      }
    })();
    globalThis.__seasonResearchFx.set(key, pending);
  }
  return globalThis.__seasonResearchFx.get(key);
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const ticker = (params.get("ticker") || "").trim().toUpperCase();
  const dataId = params.get("training");
  if (dataId) {
    const snapshot = snapshots().get(dataId);
    if (!snapshot || snapshot.ticker !== ticker) return NextResponse.json({ error: "Serie originale scaduta o non disponibile su questo server: ripetere l'analisi." }, { status: 410 });
    const cutoff = Math.min(snapshot.history.asOf, Date.UTC(snapshot.options.referenceYear + 1, 0, 1));
    const options = snapshot.options;
    return NextResponse.json({ ticker, start: snapshot.start, end: snapshot.end, options, history: {
      prices: snapshot.history.prices.filter((point) => point.time < cutoff),
      benchmark: snapshot.history.benchmark.filter((point) => point.time < cutoff),
      missingAdjustedDates: snapshot.history.missingAdjustedDates.filter((date) => parseCalendarDate(date) < cutoff),
      asOf: cutoff, costPct: snapshot.history.costPct,
    } });
  }
  const snapshotId = params.get("sensitivity");
  if (snapshotId) {
    const snapshot = snapshots().get(snapshotId);
    if (!snapshot || snapshot.ticker !== ticker) return NextResponse.json({ error: "Serie originale scaduta o non disponibile su questo server: ripetere l'analisi." }, { status: 410 });
    try {
      return NextResponse.json({ ticker, results: researchRangeSensitivity(snapshot.history, snapshot.start, snapshot.end, snapshot.options, ticker, snapshot.zones) });
    } catch (error) {
      return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
    }
  }
  const start = params.get("start");
  const end = params.get("end");
  const mode = params.get("mode") || "search";
  const regime = params.get("regime") || "all";
  const trend = params.get("trend") || "all";
  const coverage = Number(params.get("coverage") ?? 80);
  const minSuccess = Number(params.get("minSuccess") ?? 60);
  const minAverageParam = params.get("minAverage");
  const minAverage = minAverageParam == null ? null : Number(minAverageParam);
  const costPct = Number(params.get("costPct") ?? 0);
  const walkForward = params.get("walkForward") === "1";
  const priceSnapshot = params.get("priceSnapshot");
  const benchmarkSnapshot = params.get("benchmarkSnapshot");
  const today = new Date().toISOString().slice(0, 10);
  const first = parseCalendarDate(start);
  const last = parseCalendarDate(end);
  const now = parseCalendarDate(today);
  const splitYear = Number(params.get("splitYear") ?? new Date(now).getUTCFullYear() - 6);

  if (!ALL_FAMOUS_ETF_TICKERS.includes(ticker)) return NextResponse.json({ error: "Ticker non presente nel catalogo" }, { status: 400 });
  if (!["exact", "search"].includes(mode) || !["all", "bull", "bear"].includes(regime) || !["all", "up", "down"].includes(trend) ||
      first == null || last == null || first <= now || last <= first || last > now + 366 * DAY ||
      (mode === "search" && last - first > 93 * DAY) ||
      !Number.isFinite(coverage) || coverage < 50 || coverage > 100 ||
      !Number.isFinite(minSuccess) || minSuccess < 0 || minSuccess > 100 ||
      !Number.isFinite(costPct) || costPct < 0 || costPct >= 100 ||
      [priceSnapshot, benchmarkSnapshot].some((id) => id != null && (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) ||
      !Number.isInteger(splitYear) || splitYear !== new Date(now).getUTCFullYear() - 6 ||
      (minAverageParam != null && (!minAverageParam.trim() || !Number.isFinite(minAverage)))) {
    return NextResponse.json({ error: "Parametri non validi: date future entro un anno, intervallo di ricerca massimo 93 giorni e soglie valide." }, { status: 400 });
  }

  try {
    const period1 = new Date(Date.UTC(splitYear - 31, 0, 1));
    const [chartResult, benchmarkResult, summaryResult, fxResult] = await Promise.allSettled([
      priceSnapshot == null ? archivedChart(ticker, period1) : Promise.resolve().then(() => getPriceSnapshot(ticker, period1, Number(priceSnapshot))),
      benchmarkHistory(period1, today, benchmarkSnapshot == null ? null : Number(benchmarkSnapshot)),
      withTimeout(yahooFinance.quoteSummary(ticker, { modules: ["defaultKeyStatistics"] }, NO_VALIDATE), 10000, `metadati ${ticker}`),
      exchangeRate(today),
    ]);
    if (chartResult.status === "rejected") throw chartResult.reason;
    if (!chartResult.value.chart?.quotes?.length) throw new Error(`Storico ${ticker} vuoto`);
    let benchmarkError = benchmarkResult.status === "rejected" ? String(benchmarkResult.reason?.message || benchmarkResult.reason) : null;
    if (benchmarkSnapshot != null && benchmarkResult.status === "rejected") throw benchmarkResult.reason;
    const asOf = chartResult.value.archive.fetchedAt.slice(0, 10) < today ? chartResult.value.archive.fetchedAt.slice(0, 10) : today;
    const history = prepareResearchHistory(chartResult.value.chart.quotes, benchmarkResult.status === "fulfilled" ? benchmarkResult.value.chart.quotes : [], asOf);
    history.costPct = costPct;
    if (!history.prices.length) throw new Error(`Nessun prezzo di chiusura rettificato valido per ${ticker}`);
    const quality = researchSeriesQuality(history.prices.filter((point) => point.time < Date.UTC(splitYear + 1, 0, 1)));
    if (quality.status === "invalid") return NextResponse.json({
      ticker, name: chartResult.value.chart.meta?.longName || chartResult.value.chart.meta?.shortName || null,
      currency: chartResult.value.chart.meta?.currency || null, quality, asOf, fetchedAt: chartResult.value.archive.fetchedAt,
      archive: chartResult.value.archive, benchmarkArchive: benchmarkResult.status === "fulfilled" ? benchmarkResult.value.archive : null,
      firstPriceDate: new Date(history.prices[0].time).toISOString().slice(0, 10),
      lastPriceDate: new Date(history.prices.at(-1).time).toISOString().slice(0, 10),
      missingAdjusted: history.missingAdjusted, missingAdjustedDates: history.missingAdjustedDates,
      missingBenchmarkAdjusted: history.missingBenchmarkAdjusted, missingBenchmarkAdjustedDates: history.missingBenchmarkAdjustedDates,
      results: [],
    });
    if (!benchmarkError && history.benchmark.length < 200) benchmarkError = "Storico SPY rettificato insufficiente per SMA200";
    const options = { regime, trend, coverage, minSuccess, minAverage, referenceYear: splitYear, mode, resultLimit: null };
    const { analysis, candidates, zones } = researchCandidateZones(history, start, end, options, ticker);
    const summary = summaryResult.status === "fulfilled" ? summaryResult.value : null;
    const inceptionDate = normalizeDateValue(summary?.defaultKeyStatistics?.fundInceptionDate);
    const expenseRatio = normalizeExpenseRatio(null, summary);
    return NextResponse.json({
      ticker,
      walkForward: walkForward ? researchWalkForward(history, start, end, options) : null,
      name: chartResult.value.chart.meta?.longName || chartResult.value.chart.meta?.shortName || null,
      currency: chartResult.value.chart.meta?.currency || null,
      archive: chartResult.value.archive,
      benchmarkArchive: benchmarkResult.status === "fulfilled" ? benchmarkResult.value.archive : null,
      inceptionDate: inceptionDate ? inceptionDate.toISOString().slice(0, 10) : null,
      expenseRatio: Number.isFinite(expenseRatio) ? expenseRatio : null,
      metadataError: summaryResult.status === "rejected" ? String(summaryResult.reason?.message || summaryResult.reason) : null,
      fx: fxResult.status === "fulfilled" ? fxResult.value : { pair: "EUR/USD", rate: null, date: null, error: String(fxResult.reason?.message || fxResult.reason) },
      correlation: researchCorrelation(history),
      quality,
      snapshotId: zones.length
        ? saveSnapshot({ ticker, history, start, end, options, zones: zones.filter((zone) => zone.representative.admission.eligible).map(({ startDate, endDate }) => ({ startDate, endDate })) }) : null,
      asOf,
      fetchedAt: chartResult.value.archive.fetchedAt,
      firstPriceDate: new Date(history.prices[0].time).toISOString().slice(0, 10),
      lastPriceDate: new Date(history.prices.at(-1).time).toISOString().slice(0, 10),
      benchmarkError,
      missingAdjusted: history.missingAdjusted,
      missingBenchmarkAdjusted: history.missingBenchmarkAdjusted,
      missingAdjustedDates: history.missingAdjustedDates,
      missingBenchmarkAdjustedDates: history.missingBenchmarkAdjustedDates,
      splitYear,
      qualifyingWindows: analysis.qualifyingWindows ?? null,
      eligibleWindows: analysis.eligibleWindows ?? null,
      successWindows: analysis.successWindows ?? null,
      comparisonPassedWindows: candidates.filter((candidate) => candidate.admission.reasons.every((reason) =>
        ["stability_not_evaluated", "stability_insufficient", "unstable"].includes(reason))).length,
      admittedWindows: candidates.filter((candidate) => candidate.admission.eligible).length,
      results: zones.map((zone) => {
        const result = zone.representative;
        const verificationOptions = { ...options, regime: "all", trend: "all" };
        const comparison = researchPeriod(history, result, splitYear + 1, splitYear + 5, verificationOptions);
        const holdout = comparison;
        const stability = result.stability ?? (result.score == null ? { valid: 0, stable: 0 } : researchStability(history, result, options));
        const baseline = result.baseline;
        const admission = researchAdmission(result.selection, baseline, stability);
        const earliestYear = new Date(history.prices[0].time).getUTCFullYear();
        const allHistory = researchPeriod(history, result, earliestYear, new Date(history.asOf).getUTCFullYear(), options);
        const finalCheck = researchPeriod(history, result, splitYear + 6, splitYear + 10, options);
        return {
          ...addResearchPaths(history, result),
          zoneStart: zone.startDate,
          zoneEnd: zone.endDate,
          zoneWindows: zone.windows.length,
          zoneAdmitted: zone.windows.filter((window) => window.admission.eligible).length,
          selection: researchFilteredSummary(result.observations, options),
          comparison,
          comparisonBaseline: baseline,
          finalCheck,
          allHistory,
          latestOutcome: allHistory.observations.find((observation) => Number(observation.exitDate.slice(0, 4)) > splitYear + 10) ?? null,
          yearAudit: researchYearAudit(history, result, comparison, finalCheck, allHistory, { ...options, inceptionDate: inceptionDate ? inceptionDate.toISOString().slice(0, 10) : null }),
          benchmarkComparison: researchBenchmarkComparison(history, allHistory.observations),
          holdout,
          stability,
          baseline,
          currentContext: researchCurrentContext(history, result),
          admission,
          rating: admission.eligible ? "yellow" : admission.reasons.includes("comparison_insufficient") ? "unavailable" : "red",
        };
      }),
    });
  } catch (error) {
    return NextResponse.json({ error: error?.message || String(error) }, { status: 502 });
  }
}
