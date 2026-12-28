import { EXPLORATORY_WEIGHTS, percentileRanks, prepareSeries, rankCandidates, rankingFeaturesFor, shiftMonth } from "./strong-buy-features.js";

const DAY = 86400000;

function validDate(date) {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date || "") && Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === date;
}

export function prepareExploratoryHistory(history, rates, asOf) {
  if (!validDate(asOf) || !Array.isArray(rates) || typeof history?.ticker !== "string" ||
      !Array.isArray(history.prices) || !Number.isSafeInteger(history.archive?.id) || history.archive.id <= 0) {
    throw new Error("Storico o snapshot non valido");
  }
  const fetched = history.archive.fetchedAt?.slice(0, 10);
  if (!validDate(fetched) || fetched > asOf || (Date.parse(asOf) - Date.parse(fetched)) / DAY > 7) {
    throw new Error("Snapshot non aggiornato: aggiorna gli archivi");
  }
  const series = prepareSeries(history.ticker, history.currency,
    history.prices.map((point) => ({ date: point.date, adjclose: point.adjustedPrice })), rates, asOf);
  function forMode(mode) {
    const targetMonth = mode === "next" ? shiftMonth(asOf.slice(0, 7), 1) : asOf.slice(0, 7);
    const referenceDate = mode === "next" ? asOf : `${targetMonth}-01`;
    const features = rankingFeaturesFor(series, targetMonth, referenceDate);
    if (!features) return null;
    return { ...features, lastPriceDate: series.points.filter((point) => point.date < referenceDate).at(-1)?.date };
  }
  return { ticker: history.ticker, name: history.name || null, archive: history.archive,
    current: forMode("current"), next: forMode("next") };
}

export function exploratoryRanking(entries, asOf, mode, failures = []) {
  if (!validDate(asOf) || !["current", "next"].includes(mode) || !Array.isArray(entries) || !Array.isArray(failures)) {
    throw new Error("Parametri della classifica non validi");
  }
  const targetMonth = mode === "next" ? shiftMonth(asOf.slice(0, 7), 1) : asOf.slice(0, 7);
  const candidates = [], excluded = [...failures], seen = new Set(failures.map((item) => item.ticker));
  for (const entry of entries) {
    if (typeof entry?.ticker !== "string" || seen.has(entry.ticker)) throw new Error("Risposta storici duplicata o non valida");
    seen.add(entry.ticker);
    if (!entry[mode]) {
      excluded.push({ ticker: entry.ticker, detail: "Storico rettificato insufficiente o non abbastanza recente per il mese scelto" });
      continue;
    }
    candidates.push({ ...entry[mode], name: entry.name, archive: entry.archive });
  }
  excluded.sort((a, b) => a.ticker.localeCompare(b.ticker));
  if (candidates.length < 2) return { targetMonth, asOf, mode, ranked: [], excluded, eligible: candidates.length };
  const lowVolRanks = percentileRanks(candidates, "lowVol");
  const momentumRanks = percentileRanks(candidates, "momentum12");
  const byTicker = new Map(candidates.map((candidate) => [candidate.ticker, candidate]));
  const ranked = rankCandidates(candidates, { weights: EXPLORATORY_WEIGHTS }).map((entry) => ({
    ...byTicker.get(entry.ticker), score: entry.score,
    volatilityPercentile: lowVolRanks.get(entry.ticker), momentumPercentile: momentumRanks.get(entry.ticker),
  }));
  return { targetMonth, asOf, mode, ranked, excluded, eligible: candidates.length };
}
