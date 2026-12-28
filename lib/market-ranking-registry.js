import { convertPrice } from "./market-history.js";
import { parseCalendarDate } from "./seasonality-research.js";
import { COMBINED_RANKING_VERSION } from "./combined-ranking.js";

export const MARKET_RANKING_KEY = "market-ranking-registrations-v1";
const DAY = 86400000;
const date = (time) => new Date(time).toISOString().slice(0, 10);
const tickerPattern = /^[A-Z0-9][A-Z0-9.^=-]{0,19}$/;

export function validateMarketRankings(value) {
  if (!Array.isArray(value) || value.length > 10000) throw new Error("Registro classifiche non valido");
  const days = new Set();
  for (const item of value) {
    if (!item || typeof item.registeredAt !== "string" || !Number.isFinite(Date.parse(item.registeredAt)) ||
        item.day !== item.registeredAt.slice(0, 10) || parseCalendarDate(item.day) == null || days.has(item.day) ||
        typeof item.version !== "string" || !item.version || item.horizonDays !== 30 || typeof item.scope !== "string" ||
        !Array.isArray(item.tickers) || !item.tickers.length || item.tickers.length > 2000 ||
        item.tickers.some((ticker) => typeof ticker !== "string" || !tickerPattern.test(ticker)) ||
        new Set(item.tickers).size !== item.tickers.length || !Array.isArray(item.ranked) || !item.ranked.length ||
        item.ranked.length > item.tickers.length || !Array.isArray(item.excluded) ||
        !item.outcomes || typeof item.outcomes !== "object" || Array.isArray(item.outcomes)) {
      throw new Error("Registro classifiche non valido");
    }
    days.add(item.day);
    const ranked = new Set();
    for (const entry of item.ranked) {
      const ticker = entry?.row?.ticker;
      if (!item.tickers.includes(ticker) || ranked.has(ticker) ||
          !Number.isFinite(entry.score) || entry.score < 0 || entry.score > 100 ||
          !["relative", "trend", "risk"].every((key) => Number.isFinite(entry.context?.scores?.[key]) &&
            entry.context.scores[key] >= 0 && entry.context.scores[key] <= 100)) throw new Error("Classifica registrata non valida");
      ranked.add(ticker);
    }
    for (const [ticker, outcome] of Object.entries(item.outcomes)) {
      if (!ranked.has(ticker) || !outcome || parseCalendarDate(outcome.entryDate) == null ||
          parseCalendarDate(outcome.exitDate) == null || outcome.entryDate <= item.day || outcome.exitDate <= outcome.entryDate ||
          !Number.isFinite(outcome.returnEur) || !Number.isFinite(outcome.returnLocal) ||
          typeof outcome.checkedAt !== "string" || !Number.isFinite(Date.parse(outcome.checkedAt))) {
        throw new Error("Esito classifica non valido");
      }
    }
  }
  return value;
}

export function createMarketRankingRegistration(result, tickers, scope, registeredAt) {
  const snapshot = {
    registeredAt, day: registeredAt.slice(0, 10), version: COMBINED_RANKING_VERSION, horizonDays: 30,
    scope, tickers: [...tickers], ranked: structuredClone(result.ranked), excluded: structuredClone(result.excluded), outcomes: {},
  };
  validateMarketRankings([snapshot]);
  return snapshot;
}

export async function saveMarketRanking(storage, locks, snapshot, signal) {
  if (!locks?.request) throw new Error("Il browser non supporta il blocco sicuro del registro tra schede");
  return locks.request(MARKET_RANKING_KEY, async () => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const saved = validateMarketRankings(JSON.parse(storage.getItem(MARKET_RANKING_KEY) || "[]"));
    if (saved.some((item) => item.day === snapshot.day)) return { saved, added: false };
    const next = validateMarketRankings([...saved, snapshot]);
    storage.setItem(MARKET_RANKING_KEY, JSON.stringify(next));
    return { saved: next, added: true };
  });
}

export async function saveMarketRankingOutcomes(storage, locks, snapshot, outcomes) {
  if (!locks?.request) throw new Error("Il browser non supporta il blocco sicuro del registro tra schede");
  return locks.request(MARKET_RANKING_KEY, async () => {
    const saved = validateMarketRankings(JSON.parse(storage.getItem(MARKET_RANKING_KEY) || "[]"));
    const index = saved.findIndex((item) => item.day === snapshot.day);
    if (index < 0) throw new Error("Registrazione non più disponibile");
    const original = saved[index];
    if (original.registeredAt !== snapshot.registeredAt || original.version !== snapshot.version ||
        JSON.stringify(original.ranked) !== JSON.stringify(snapshot.ranked) ||
        JSON.stringify(original.tickers) !== JSON.stringify(snapshot.tickers)) {
      throw new Error("Classifica modificata durante la verifica");
    }
    const existing = saved[index].outcomes;
    for (const ticker of Object.keys(outcomes)) {
      if (Object.hasOwn(existing, ticker)) throw new Error(`Esito già registrato: ${ticker}`);
    }
    const next = saved.map((item, position) => position === index ? { ...item, outcomes: { ...existing, ...outcomes } } : item);
    validateMarketRankings(next);
    storage.setItem(MARKET_RANKING_KEY, JSON.stringify(next));
    return next;
  });
}

export function marketRankingOutcome(history, rates, registeredDay, today, checkedAt) {
  const registered = parseCalendarDate(registeredDay);
  const current = parseCalendarDate(today);
  if (registered == null || current == null || !Array.isArray(history?.prices)) throw new Error("Dati di verifica non validi");
  const prices = [...history.prices].sort((a, b) => a.date.localeCompare(b.date));
  if (prices.some((point, index) => parseCalendarDate(point.date) == null || (index && point.date === prices[index - 1].date))) {
    throw new Error("Date dello storico non valide");
  }
  const entry = prices.find((point) => point.date > registeredDay);
  if (!entry || parseCalendarDate(entry.date) - registered > 7 * DAY) throw new Error("Prima seduta successiva non disponibile");
  const end = parseCalendarDate(entry.date) + 30 * DAY;
  if (current <= end) return null;
  if (parseCalendarDate(history.archive?.fetchedAt?.slice(0, 10)) == null || history.archive.fetchedAt.slice(0, 10) <= date(end)) {
    throw new Error("Archivio non aggiornato dopo la fine del periodo");
  }
  const window = prices.filter((point) => point.date >= entry.date && parseCalendarDate(point.date) <= end);
  const exit = window.at(-1);
  if (!exit || exit.date <= entry.date || end - parseCalendarDate(exit.date) > 7 * DAY ||
      window.some((point, index) => !Number.isFinite(point.adjustedPrice) || point.adjustedPrice <= 0 ||
        (index && parseCalendarDate(point.date) - parseCalendarDate(window[index - 1].date) > 7 * DAY))) {
    throw new Error("Prezzi rettificati o sedute della finestra non disponibili");
  }
  const entryEur = convertPrice(entry.adjustedPrice, entry.date, history.currency, "EUR", rates);
  const exitEur = convertPrice(exit.adjustedPrice, exit.date, history.currency, "EUR", rates);
  if (!(entryEur > 0 && exitEur > 0)) throw new Error("Cambio non disponibile");
  return { entryDate: entry.date, exitDate: exit.date, returnEur: (exitEur / entryEur - 1) * 100,
    returnLocal: (exit.adjustedPrice / entry.adjustedPrice - 1) * 100, archive: history.archive, checkedAt };
}
