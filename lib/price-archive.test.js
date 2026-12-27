import test from "node:test";
import assert from "node:assert/strict";
import { archivedChart, openPriceArchive, readPriceSnapshot } from "./price-archive.js";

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
