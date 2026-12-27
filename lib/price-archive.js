import { DatabaseSync } from "node:sqlite";
import { gzipSync, gunzipSync } from "node:zlib";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { yahooFinance, withTimeout, NO_VALIDATE } from "./yahoo.js";

const inFlight = new WeakMap();

export function openPriceArchive(path = process.env.ETF_PRICE_DB || join(process.cwd(), ".data", "prices.sqlite")) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
  db.exec(`CREATE TABLE IF NOT EXISTS price_snapshots (
    id INTEGER PRIMARY KEY,
    ticker TEXT NOT NULL,
    requested_from TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    payload BLOB NOT NULL,
    UNIQUE(ticker, requested_from, fetched_at)
  ); CREATE INDEX IF NOT EXISTS price_snapshot_lookup ON price_snapshots(ticker, requested_from, fetched_at DESC);`);
  return db;
}

function sharedArchive() {
  if (!globalThis.__ETF_PRICE_ARCHIVE__) globalThis.__ETF_PRICE_ARCHIVE__ = openPriceArchive();
  return globalThis.__ETF_PRICE_ARCHIVE__;
}

function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

export function readPriceSnapshot(db, ticker, from, id = null) {
  if (!validDate(from) || typeof ticker !== "string" || !ticker) throw new Error("Parametri archivio non validi");
  const row = id == null
    ? db.prepare("SELECT * FROM price_snapshots WHERE ticker = ? AND requested_from <= ? ORDER BY fetched_at DESC, id DESC LIMIT 1").get(ticker, from)
    : db.prepare("SELECT * FROM price_snapshots WHERE id = ? AND ticker = ? AND requested_from <= ?").get(id, ticker, from);
  if (!row) return null;
  const chart = JSON.parse(gunzipSync(row.payload).toString("utf8"));
  if (!Array.isArray(chart.quotes)) throw new Error(`Archivio ${ticker}: serie non valida`);
  return { chart, archive: { id: Number(row.id), fetchedAt: row.fetched_at, requestedFrom: row.requested_from } };
}

export function getPriceSnapshot(ticker, period1, id) {
  const from = period1.toISOString().slice(0, 10);
  const result = readPriceSnapshot(sharedArchive(), ticker, from, id);
  if (!result) throw new Error(`Snapshot ${id} non disponibile o con storico insufficiente per ${ticker}`);
  return result;
}

export function latestPriceSnapshot(ticker, period1) {
  return readPriceSnapshot(sharedArchive(), ticker, period1.toISOString().slice(0, 10));
}

export async function archivedChart(ticker, period1, { db = sharedArchive(), refresh = false, now = new Date(), download } = {}) {
  const from = period1 instanceof Date && Number.isFinite(period1.getTime()) ? period1.toISOString().slice(0, 10) : "";
  if (!validDate(from) || typeof ticker !== "string" || !ticker || !Number.isFinite(now.getTime())) throw new Error("Parametri archivio non validi");
  const existing = readPriceSnapshot(db, ticker, from);
  if (existing && (!refresh || existing.archive.fetchedAt.slice(0, 10) === now.toISOString().slice(0, 10))) return existing;
  if (!inFlight.has(db)) inFlight.set(db, new Map());
  const pending = inFlight.get(db);
  const key = `${ticker}:${from}`;
  if (pending.has(key)) return pending.get(key);
  const load = download || (() => withTimeout(yahooFinance.chart(ticker, {
    period1: new Date(`${from}T00:00:00Z`), interval: "1d", return: "array", events: "div|split",
  }, NO_VALIDATE), 25000, `storico ${ticker}`));
  const task = (async () => {
    const chart = await load();
    if (!chart || !Array.isArray(chart.quotes) || !chart.quotes.some((quote) =>
      quote.date && Number.isFinite(new Date(quote.date).getTime()) &&
      ((Number.isFinite(quote.close) && quote.close > 0) || (Number.isFinite(quote.adjclose) && quote.adjclose > 0)))) {
      throw new Error(`Yahoo ${ticker}: risposta storica non valida o vuota`);
    }
    const result = db.prepare("INSERT INTO price_snapshots(ticker, requested_from, fetched_at, payload) VALUES (?, ?, ?, ?)")
      .run(ticker, from, now.toISOString(), gzipSync(JSON.stringify(chart)));
    return readPriceSnapshot(db, ticker, from, Number(result.lastInsertRowid));
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}
