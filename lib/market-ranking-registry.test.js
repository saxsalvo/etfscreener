import test from "node:test";
import assert from "node:assert/strict";
import { MARKET_RANKING_KEY, createMarketRankingRegistration, marketRankingOutcome, saveMarketRanking, saveMarketRankingOutcomes, validateMarketRankings } from "./market-ranking-registry.js";

function storage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
const locks = { request: async (_key, callback) => callback() };
function snapshot(day = "2026-01-01") {
  return createMarketRankingRegistration({
    ranked: [{ row: { ticker: "SPY" }, score: 60, context: { scores: { relative: 70, trend: 50, risk: 50 } } }],
    excluded: [],
  }, ["SPY"], "watchlist", `${day}T12:00:00.000Z`);
}

test("keeps the first daily ranking and rejects changes to recorded outcomes", async () => {
  const store = storage();
  const first = snapshot();
  assert.equal((await saveMarketRanking(store, locks, first)).added, true);
  const later = snapshot();
  later.ranked[0].score = 90;
  assert.equal((await saveMarketRanking(store, locks, later)).added, false);
  assert.equal(JSON.parse(store.getItem(MARKET_RANKING_KEY))[0].ranked[0].score, 60);
  const outcome = { entryDate: "2026-01-02", exitDate: "2026-02-01", returnEur: 1, returnLocal: 2, checkedAt: "2026-02-02T10:00:00Z" };
  const changed = structuredClone(first);
  changed.ranked[0].score = 90;
  await assert.rejects(saveMarketRankingOutcomes(store, locks, changed, { SPY: outcome }), /modificata/);
  await saveMarketRankingOutcomes(store, locks, first, { SPY: outcome });
  await assert.rejects(saveMarketRankingOutcomes(store, locks, first, { SPY: outcome }), /già registrato/);
  await assert.rejects(saveMarketRanking(store, null, snapshot("2026-01-02")), /blocco sicuro/);
  assert.equal(validateMarketRankings(JSON.parse(store.getItem(MARKET_RANKING_KEY)))[0].outcomes.SPY.returnEur, 1);
});

test("verifies the next session and 30-calendar-day outcome in EUR without future leakage", () => {
  const history = { ticker: "SPY", currency: "USD", archive: { id: 2, fetchedAt: "2026-02-02T10:00:00Z" },
    prices: ["2026-01-02", "2026-01-09", "2026-01-16", "2026-01-23", "2026-01-30", "2026-02-01", "2026-02-02"]
      .map((date, index) => ({ date, adjustedPrice: index < 5 ? 100 : index === 5 ? 110 : 999 })) };
  const rates = [{ date: "2026-01-02", rates: { USD: 2 } }, { date: "2026-02-01", rates: { USD: 1 } }];
  assert.equal(marketRankingOutcome(history, rates, "2026-01-01", "2026-02-01", "2026-02-01T10:00:00Z"), null);
  const result = marketRankingOutcome(history, rates, "2026-01-01", "2026-02-02", "2026-02-02T10:00:00Z");
  assert.equal(result.entryDate, "2026-01-02");
  assert.equal(result.exitDate, "2026-02-01");
  assert.ok(Math.abs(result.returnLocal - 10) < 1e-10);
  assert.ok(Math.abs(result.returnEur - 120) < 1e-10);
  assert.throws(() => marketRankingOutcome({ ...history, archive: { fetchedAt: "2026-02-01T10:00:00Z" } }, rates, "2026-01-01", "2026-02-02", "2026-02-02T10:00:00Z"), /non aggiornato/);
  assert.throws(() => marketRankingOutcome({ ...history, prices: history.prices.map((point, i) => i === 2 ? { ...point, adjustedPrice: null } : point) }, rates, "2026-01-01", "2026-02-02", "2026-02-02T10:00:00Z"), /rettificati/);
});
