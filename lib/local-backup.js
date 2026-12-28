import { parsePositionDraft } from "./portfolio-draft.js";
import { ledgerFromJson } from "./portfolio-ledger.js";
import { parseCalendarDate } from "./seasonality-research.js";
import { MARKET_RANKING_KEY, validateMarketRankings } from "./market-ranking-registry.js";

export const BACKUP_KEYS = [
  "etf_watchlist_v1", "etf_watchlist_notes", "seasonality-registrations-v1",
  "portfolio-positions-draft-v1", "portfolio-ledger-draft-v1", "etf_simulations", "etf_dashboard_alerts", MARKET_RANKING_KEY,
];

export function validRegistrationOutcome(outcome) {
  return outcome && parseCalendarDate(outcome.entryDate) != null && parseCalendarDate(outcome.exitDate) != null &&
    outcome.exitDate > outcome.entryDate && parseCalendarDate(outcome.asOf) != null &&
    outcome.exitDate < outcome.asOf && Number.isFinite(outcome.returnPct) &&
    Number.isInteger(outcome.missingAdjusted) && outcome.missingAdjusted >= 0 &&
    typeof outcome.checkedAt === "string" && Number.isFinite(Date.parse(outcome.checkedAt));
}

export function validateRegistrations(value) {
  if (!Array.isArray(value) || value.length > 10000 || value.some((item) =>
    !item || typeof item.ticker !== "string" || !/^[A-Z0-9][A-Z0-9.^=-]{0,19}$/.test(item.ticker) ||
    parseCalendarDate(item.startDate) == null || parseCalendarDate(item.endDate) == null || item.startDate >= item.endDate ||
    typeof item.registeredAt !== "string" || !Number.isFinite(Date.parse(item.registeredAt)) ||
    (item.outcome != null && !validRegistrationOutcome(item.outcome)))) throw new Error("Registrazioni non valide");
  return value;
}

function validateEntry(key, text) {
  if (text == null) return;
  if (typeof text !== "string") throw new Error(`Dato non valido: ${key}`);
  const value = JSON.parse(text);
  if (key === "etf_watchlist_v1" && (!Array.isArray(value) || value.length > 2000 ||
      value.some((ticker) => typeof ticker !== "string" || !/^[A-Z0-9][A-Z0-9.^=-]{0,19}$/.test(ticker)) ||
      new Set(value).size !== value.length)) throw new Error("Watchlist non valida");
  if (key === "etf_watchlist_notes" && (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.entries(value).some(([ticker, note]) => ticker.length > 100 || typeof note !== "string" || note.length > 10000))) throw new Error("Note non valide");
  if (key === "seasonality-registrations-v1") validateRegistrations(value);
  if (key === MARKET_RANKING_KEY) validateMarketRankings(value);
  if (key === "portfolio-positions-draft-v1") parsePositionDraft(text);
  if (key === "portfolio-ledger-draft-v1") ledgerFromJson(text);
  if (key === "etf_simulations" && (!Array.isArray(value) || value.length > 10000 || value.some((item) =>
    !item || typeof item.id !== "string" || typeof item.ticker !== "string" || typeof item.name !== "string" ||
    !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.purchasePrice) || item.purchasePrice <= 0 ||
    typeof item.purchasedAt !== "string" || !Number.isFinite(Date.parse(item.purchasedAt)) ||
    !item.snapshot || typeof item.snapshot !== "object" || Array.isArray(item.snapshot)))) throw new Error("Simulazioni non valide");
  if (key === "etf_dashboard_alerts" && (!value || typeof value.enabled !== "boolean" ||
      !Number.isFinite(value.dailyMove) || value.dailyMove <= 0)) throw new Error("Impostazioni avvisi non valide");
}

export function createLocalBackup(storage) {
  const entries = Object.fromEntries(BACKUP_KEYS.map((key) => [key, storage.getItem(key)]));
  for (const key of BACKUP_KEYS) validateEntry(key, entries[key]);
  return { version: 1, entries };
}

export function parseLocalBackup(text) {
  if (typeof text !== "string" || text.length > 5_000_000) throw new Error("Backup non valido o troppo grande");
  const backup = JSON.parse(text);
  if (!backup || backup.version !== 1 || !backup.entries || typeof backup.entries !== "object" ||
      Array.isArray(backup.entries) || Object.keys(backup.entries).some((key) => !BACKUP_KEYS.includes(key)) ||
      BACKUP_KEYS.some((key) => key !== MARKET_RANKING_KEY && !Object.hasOwn(backup.entries, key))) throw new Error("Formato backup non valido");
  for (const key of BACKUP_KEYS) validateEntry(key, backup.entries[key]);
  return backup;
}

export function restoreLocalBackup(storage, backup) {
  const entries = parseLocalBackup(JSON.stringify(backup)).entries;
  const previous = Object.fromEntries(BACKUP_KEYS.map((key) => [key, storage.getItem(key)]));
  const write = (key, value) => value == null ? storage.removeItem(key) : storage.setItem(key, value);
  try {
    for (const key of BACKUP_KEYS) {
      if (key === MARKET_RANKING_KEY && !Object.hasOwn(entries, key)) continue;
      write(key, key === "etf_watchlist_v1" && entries[key] == null ? "[]" : entries[key]);
    }
  } catch (error) {
    const failed = [];
    for (const key of BACKUP_KEYS) {
      try { write(key, previous[key]); } catch { failed.push(key); }
    }
    if (failed.length) throw new Error(`Ripristino parziale; impossibile recuperare: ${failed.join(", ")}. ${error.message}`);
    throw new Error(`Ripristino annullato; dati precedenti recuperati. ${error.message}`);
  }
}
