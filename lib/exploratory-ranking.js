import { EXPLORATORY_WEIGHTS, featuresFor, MIN_ETF, percentileRanks, prepareSeries, rankCandidates, shiftMonth, TICKERS } from "./strong-buy-features.js";

const DAY = 86400000;

function validDate(date) {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date || "") && Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === date;
}

export function exploratoryRanking(histories, rates, asOf, mode, failures = []) {
  if (!validDate(asOf) || !["current", "next"].includes(mode) || !Array.isArray(histories) || !Array.isArray(rates)) {
    throw new Error("Parametri della classifica non validi");
  }
  const targetMonth = mode === "next" ? shiftMonth(asOf.slice(0, 7), 1) : asOf.slice(0, 7);
  const candidates = [], excluded = [...failures], seen = new Set(failures.map((item) => item.ticker));
  for (const history of histories) {
    const ticker = history?.ticker;
    if (!TICKERS.includes(ticker) || seen.has(ticker)) throw new Error("Risposta storici duplicata o non valida");
    seen.add(ticker);
    try {
      if (!Array.isArray(history.prices) || !Number.isSafeInteger(history.archive?.id) || history.archive.id <= 0) {
        throw new Error("Storico o snapshot non valido");
      }
      const fetched = history.archive.fetchedAt?.slice(0, 10);
      if (!validDate(fetched) || fetched > asOf || (Date.parse(asOf) - Date.parse(fetched)) / DAY > 7) {
        throw new Error("Snapshot non aggiornato: aggiorna gli archivi");
      }
      const series = prepareSeries(ticker, history.currency,
        history.prices.map((point) => ({ date: point.date, adjclose: point.adjustedPrice })), rates, asOf);
      const features = featuresFor(series, targetMonth);
      if (!features) throw new Error("Storico rettificato insufficiente o non abbastanza recente per il mese scelto");
      const lastPriceDate = series.points.filter((point) => point.date < `${targetMonth}-01`).at(-1)?.date;
      candidates.push({ ...features, name: history.name || null, lastPriceDate, archive: history.archive });
    } catch (error) {
      excluded.push({ ticker, detail: error.message || String(error) });
    }
  }
  for (const ticker of TICKERS) {
    if (!seen.has(ticker)) excluded.push({ ticker, detail: "Storico non ricevuto" });
  }
  excluded.sort((a, b) => a.ticker.localeCompare(b.ticker));
  if (candidates.length < MIN_ETF) return { targetMonth, asOf, mode, ranked: [], excluded, eligible: candidates.length };
  const lowVolRanks = percentileRanks(candidates, "lowVol");
  const momentumRanks = percentileRanks(candidates, "momentum12");
  const byTicker = new Map(candidates.map((candidate) => [candidate.ticker, candidate]));
  const ranked = rankCandidates(candidates, { weights: EXPLORATORY_WEIGHTS }).map((entry) => ({
    ...byTicker.get(entry.ticker), score: entry.score,
    volatilityPercentile: lowVolRanks.get(entry.ticker), momentumPercentile: momentumRanks.get(entry.ticker),
  }));
  return { targetMonth, asOf, mode, ranked, excluded, eligible: candidates.length };
}
