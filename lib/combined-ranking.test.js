import test from "node:test";
import assert from "node:assert/strict";
import { buildCombinedRanking, combinedBenchmark, combinedMarketContext, combinedScore } from "./combined-ranking.js";

function history(ticker, currency = "EUR") {
  const prices = Array.from({ length: 300 }, (_, index) => ({
    date: new Date(Date.UTC(2025, 2, 7 + index)).toISOString().slice(0, 10),
    adjustedPrice: 100 + index * 0.1,
    volume: 1000,
  }));
  return { ticker, currency, prices, archive: { id: 1, fetchedAt: "2026-01-01T10:00:00Z" } };
}

test("selects explicit benchmarks and leaves ambiguous instruments unclassified", () => {
  assert.equal(combinedBenchmark("VT", ["international"]), "VT");
  assert.equal(combinedBenchmark("BND", ["bonds"]), "BND");
  assert.equal(combinedBenchmark("GLD", []), "GLD");
  assert.equal(combinedBenchmark("TEST", ["crypto"]), null);
});

test("uses 63 common sessions in EUR, excludes future data and computes the component metrics", () => {
  const asset = history("VT", "USD");
  const benchmark = history("BND");
  const rates = asset.prices.map(({ date }) => ({ date, rates: { USD: 2 } }));
  const context = combinedMarketContext(asset, benchmark, rates, "2026-01-01", "2026-01-01");
  const first = asset.prices.at(-64);
  const last = asset.prices.at(-1);
  assert.equal(context.startDate, first.date);
  assert.equal(context.date, last.date);
  assert.ok(Math.abs(context.relative) < 1e-10);
  assert.equal(context.scores.relative, 50);
  assert.equal(context.scores.trend, 100);
  assert.equal(context.drawdown, 0);
  assert.equal(context.rsi, 100);
  assert.equal(context.rvol, 1);
  assert.ok(context.volatility >= 0);
  const withFuture = { ...asset, prices: [...asset.prices, { date: "2026-01-01", adjustedPrice: 9999, volume: 1000 }] };
  assert.deepEqual(combinedMarketContext(withFuture, benchmark, rates, "2026-01-01", "2026-01-01"), context);
});

test("includes exchange-rate movements in the relative return", () => {
  const asset = history("VT", "USD");
  const benchmark = history("BND");
  const rates = asset.prices.map(({ date }, index) => ({ date, rates: { USD: index === 299 ? 1.9 : 2 } }));
  const context = combinedMarketContext(asset, benchmark, rates, "2026-01-01", "2026-01-01");
  const first = asset.prices.at(-64).adjustedPrice;
  const last = asset.prices.at(-1).adjustedPrice;
  const expected = ((last / 1.9) / (first / 2) - last / first) * 100;
  assert.ok(Math.abs(context.relative - expected) < 1e-10);
  assert.ok(context.scores.relative > 50);
});

test("does not score stale, missing, insufficient or unconvertible histories", () => {
  const asset = history("VT", "USD");
  const benchmark = history("BND");
  const rates = asset.prices.map(({ date }) => ({ date, rates: { USD: 2 } }));
  assert.throws(() => combinedMarketContext(asset, benchmark, rates, "2026-01-01", "2026-01-09"), { code: "stale" });
  assert.throws(() => combinedMarketContext({ ...asset, prices: asset.prices.slice(-251) }, benchmark, rates, "2026-01-01", "2026-01-01"), { code: "insufficient_history" });
  assert.throws(() => combinedMarketContext(asset, { ...benchmark, prices: benchmark.prices.slice(-63) }, rates, "2026-01-01", "2026-01-01"), { code: "insufficient_common" });
  const missing = { ...asset, prices: asset.prices.map((point, index) => index === 250 ? { ...point, adjustedPrice: null } : point) };
  assert.throws(() => combinedMarketContext(missing, benchmark, rates, "2026-01-01", "2026-01-01"), { code: "missing_adjusted" });
  assert.throws(() => combinedMarketContext({ ...asset, prices: [null] }, benchmark, rates, "2026-01-01", "2026-01-01"), { code: "invalid_history" });
  assert.throws(() => combinedMarketContext(asset, benchmark, [], "2026-01-01", "2026-01-01"), { code: "exchange_rate" });
});

test("renormalizes the market weights without using seasonality", () => {
  const context = { scores: { relative: 40, trend: 60, risk: 80 } };
  assert.ok(Math.abs(combinedScore(context) - (0.25 * 40 + 0.15 * 60 + 0.15 * 80) / 0.55) < 1e-10);
  assert.throws(() => combinedScore({ scores: { relative: null, trend: 60, risk: 80 } }), { code: "invalid_scores" });
});

test("ranks selected tickers once even without admitted seasonal zones or reports", async () => {
  const calls = [];
  const asset = history("SPY");
  const benchmark = history("VT");
  const fetcher = async (url) => {
    calls.push(url);
    const body = url === "/api/portfolio-rates" ? { rates: [] } : url === "/api/history?ticker=SPY" ? asset : benchmark;
    return { ok: true, json: async () => body };
  };
  const result = await buildCombinedRanking(["SPY", "SPY", "USDU"], [], { fetcher, today: "2026-01-01" });
  assert.deepEqual(result.ranked.map(({ row }) => row.ticker), ["SPY"]);
  assert.equal(result.excluded[0].code, "no_benchmark");
  assert.equal(calls.filter((url) => url === "/api/history?ticker=SPY").length, 1);
  assert.equal(calls.filter((url) => url === "/api/history?ticker=VT").length, 1);
  assert.equal(calls.filter((url) => url === "/api/portfolio-rates").length, 1);
});

test("reports fetch failures instead of creating scores", async () => {
  const result = await buildCombinedRanking(["VT"], [], {
    today: "2026-01-01",
    fetcher: async () => ({ ok: false, status: 503, json: async () => ({ error: "provider unavailable" }) }),
  });
  assert.equal(result.ranked.length, 0);
  assert.equal(result.excluded[0].code, "request_failed");
  assert.match(result.excluded[0].detail, /provider unavailable/);
});

test("does not return a partial ranking after cancellation", async () => {
  const controller = new AbortController();
  const fetcher = async () => {
    controller.abort();
    throw new DOMException("Aborted", "AbortError");
  };
  await assert.rejects(
    buildCombinedRanking(["VT"], [], { today: "2026-01-01", signal: controller.signal, fetcher }),
    { name: "AbortError" },
  );
});
