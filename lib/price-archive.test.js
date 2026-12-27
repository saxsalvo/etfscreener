import test from "node:test";
import assert from "node:assert/strict";
import { archivedChart, createNeonPriceArchive, openPriceArchive, readPriceSnapshot } from "./price-archive.js";

test("archive reuses immutable snapshots, updates explicitly and preserves earlier revisions", async () => {
  const db = openPriceArchive(":memory:");
  let requests = 0;
  const download = async () => ({ quotes: [{ date: "2020-01-02", close: 100, adjclose: 100 + requests++ }] });
  const from = new Date("2020-01-01T00:00:00Z");
  const first = await archivedChart("SPY", from, { db, now: new Date("2026-01-01T12:00:00Z"), download });
  const stale = await archivedChart("SPY", from, { db, now: new Date("2026-01-02T12:00:00Z"), download });
  assert.equal(stale.archive.id, first.archive.id);
  assert.equal(requests, 1);
  const second = await archivedChart("SPY", from, { db, refresh: true, now: new Date("2026-01-02T12:00:00Z"), download });
  assert.notEqual(first.archive.id, second.archive.id);
  assert.equal(second.chart.quotes[0].adjclose, 101);
  assert.equal(readPriceSnapshot(db, "SPY", "2020-01-01", first.archive.id).chart.quotes[0].adjclose, 100);
  await archivedChart("SPY", from, { db, refresh: true, now: new Date("2026-01-02T13:00:00Z"), download });
  assert.equal(requests, 2);
  db.close();
});

test("archive expands requested history and rejects invalid responses without overwriting snapshots", async () => {
  const db = openPriceArchive(":memory:");
  const download = async () => ({ quotes: [{ date: "2020-01-02", adjclose: 100 }] });
  const first = await archivedChart("A", new Date("2020-01-01"), { db, download });
  assert.equal(readPriceSnapshot(db, "A", "2010-01-01"), null);
  await assert.rejects(archivedChart("A", new Date("2010-01-01"), { db, download: async () => ({ quotes: [] }) }), /non valida/);
  assert.equal(readPriceSnapshot(db, "A", "2020-01-01").archive.id, first.archive.id);
  db.close();
});

test("Neon snapshots are shared between instances and older revisions remain addressable", async () => {
  const rows = [];
  const sql = { async query(statement, params = []) {
    if (statement.startsWith("CREATE TABLE")) return [];
    if (statement.startsWith("INSERT")) {
      const [ticker, requested_from, fetched_at, payload] = params;
      const row = { id: String(rows.length + 1), ticker, requested_from, fetched_at, payload };
      rows.push(row);
      return [{ id: row.id }];
    }
    if (statement.startsWith("SELECT id, ticker")) {
      const [ticker, from, id] = params;
      return rows.filter((row) => row.ticker === ticker && row.requested_from <= from && (id == null || row.id === String(id))).sort((a, b) => b.fetched_at.localeCompare(a.fetched_at)).slice(0, 1);
    }
    throw new Error("Unexpected query");
  } };
  const firstDb = createNeonPriceArchive(sql);
  const secondDb = createNeonPriceArchive(sql);
  const from = new Date("2020-01-01T00:00:00Z");
  let downloads = 0;
  const download = async () => ({ quotes: [{ date: "2020-01-02", adjclose: 100 + downloads++ }] });
  const first = await archivedChart("SPY", from, { db: firstDb, download, now: new Date("2026-01-01T12:00:00Z") });
  const reused = await archivedChart("SPY", from, { db: secondDb, download, now: new Date("2026-01-02T12:00:00Z") });
  assert.equal(reused.archive.id, first.archive.id);
  assert.equal(downloads, 1);
  const updated = await archivedChart("SPY", from, { db: secondDb, download, refresh: true, now: new Date("2026-01-02T12:00:00Z") });
  assert.notEqual(updated.archive.id, first.archive.id);
  assert.equal((await secondDb.read("SPY", "2020-01-01", first.archive.id)).chart.quotes[0].adjclose, 100);
  assert.equal(await firstDb.read("QQQ", "2020-01-01", first.archive.id), null);
});

test("Neon failures are surfaced rather than silently switching to local storage", async () => {
  const db = createNeonPriceArchive({ query: async () => { throw new Error("database non disponibile"); } });
  await assert.rejects(archivedChart("SPY", new Date("2020-01-01"), { db }), /database non disponibile/);
});

test("concurrent Neon instances reuse the stored snapshot after an insert collision", async () => {
  let row;
  const sql = { async query(statement, params = []) {
    if (statement.startsWith("CREATE TABLE")) return [];
    if (statement.startsWith("SELECT id, ticker")) {
      return row && row.ticker === params[0] && row.requested_from <= params[1] && (params[2] == null || String(params[2]) === row.id) ? [row] : [];
    }
    if (statement.startsWith("INSERT")) {
      if (row) return [];
      row = { id: "1", ticker: params[0], requested_from: params[1], fetched_at: params[2], payload: params[3] };
      return [{ id: row.id }];
    }
    if (statement.startsWith("SELECT id FROM")) return row ? [{ id: row.id }] : [];
    throw new Error("Unexpected query");
  } };
  let count = 0;
  let release;
  const bothStarted = new Promise((resolve) => { release = resolve; });
  const download = async () => {
    count += 1;
    if (count === 2) release();
    await bothStarted;
    return { quotes: [{ date: "2020-01-02", adjclose: 100 }] };
  };
  const options = { download, now: new Date("2026-01-01T12:00:00Z") };
  const from = new Date("2020-01-01");
  const results = await Promise.all([
    archivedChart("SPY", from, { ...options, db: createNeonPriceArchive(sql) }),
    archivedChart("SPY", from, { ...options, db: createNeonPriceArchive(sql) }),
  ]);
  assert.equal(results[0].archive.id, results[1].archive.id);
  assert.equal(count, 2);
});
