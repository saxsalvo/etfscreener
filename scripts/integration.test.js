import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { archivedChart, openPriceArchive } from "../lib/price-archive.js";

const base = process.env.TEST_BASE_URL;
if (!base || !/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(base)) {
  throw new Error("Impostare TEST_BASE_URL su un server locale di test, ad esempio http://127.0.0.1:3100");
}

test("main pages respond with their expected titles", async () => {
  for (const [path, title] of [["/", "ETF"], ["/market", "Mercati"], ["/portfolio", "portafoglio"], ["/future-seasonality", "stagionalità"], ["/research-ranking", "volatilità"]]) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200, path);
    assert.match((await response.text()).toLowerCase(), new RegExp(title.toLowerCase()), path);
  }
});

test("price and registration APIs reject invalid input without calling providers", async () => {
  for (const path of [
    "/api/history?ticker=NOT_A_TICKER",
    "/api/history?ticker=SPY&archiveId=invalid",
    "/api/history?ticker=SPY&from=2025-02-30",
    "/api/seasonality-registration?ticker=SPY&start=2025-01-01&end=not-a-date",
    "/api/seasonality-research?ticker=NOT_A_TICKER&start=2025-01-01&end=2025-02-01",
  ]) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 400, path);
    const body = await response.json();
    assert.equal(typeof body.error, "string", path);
  }
});

test("history and registration use a persisted synthetic price snapshot", { skip: !process.env.TEST_PRICE_DB }, async () => {
  const path = process.env.TEST_PRICE_DB;
  if (!/^integration-test-prices-[a-zA-Z0-9-]+\.sqlite$/.test(basename(path)) || existsSync(path)) {
    throw new Error("TEST_PRICE_DB deve indicare un nuovo database di test dedicato");
  }
  const year = new Date().getUTCFullYear() - 1;
  const start = `${year}-01-02`;
  const end = `${year}-01-06`;
  const db = openPriceArchive(path);
  const snapshot = await archivedChart("SPY", new Date("1980-01-01T00:00:00Z"), {
    db,
    download: async () => ({
      meta: { currency: "USD", longName: "Synthetic SPY" },
      quotes: [{ date: `${year}-01-01`, close: null, adjclose: null },
        { date: start, close: 100, adjclose: 90 }, { date: end, close: 100, adjclose: 99 }],
      events: { splits: [] },
    }),
  });
  const recentSnapshot = await archivedChart("QQQ", new Date(`${year - 1}-01-01T00:00:00Z`), {
    db,
    download: async () => ({ meta: { currency: "USD" },
      quotes: [{ date: start, close: 100, adjclose: 90 }, { date: end, close: 100, adjclose: 99 }],
      events: { splits: [] } }),
  });
  db.close();
  const historyResponse = await fetch(`${base}/api/history?ticker=SPY&archiveId=${snapshot.archive.id}`);
  assert.equal(historyResponse.status, 200);
  const history = await historyResponse.json();
  assert.equal(history.archive.id, snapshot.archive.id);
  assert.equal(history.name, "Synthetic SPY");
  assert.equal(history.prices.length, 2);
  assert.equal(history.prices[0].closePrice, 100);
  assert.equal(history.prices[0].adjustedPrice, 90);
  const completeResponse = await fetch(`${base}/api/history?ticker=SPY&archiveId=${snapshot.archive.id}&includeMissingAdjusted=1`);
  assert.equal(completeResponse.status, 200);
  const complete = await completeResponse.json();
  assert.equal(complete.prices.length, 3);
  assert.equal(complete.prices[0].adjustedPrice, null);
  const recentResponse = await fetch(`${base}/api/history?ticker=SPY&archiveId=${snapshot.archive.id}&includeMissingAdjusted=1&from=${start}`);
  assert.equal(recentResponse.status, 200);
  assert.equal((await recentResponse.json()).prices.length, 2);
  const shorterResponse = await fetch(`${base}/api/history?ticker=QQQ&archiveOnly=1&from=${start}`);
  assert.equal(shorterResponse.status, 200);
  assert.equal((await shorterResponse.json()).archive.id, recentSnapshot.archive.id);
  const missingResponse = await fetch(`${base}/api/history?ticker=IWM&archiveOnly=1`);
  assert.equal(missingResponse.status, 404);
  const response = await fetch(`${base}/api/seasonality-registration?ticker=SPY&start=${start}&end=${end}`);
  assert.equal(response.status, 200);
  const outcome = await response.json();
  assert.equal(outcome.archive.id, snapshot.archive.id);
  assert.ok(Math.abs(outcome.returnPct - 10) < 1e-8);
});
