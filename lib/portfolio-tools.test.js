import test from "node:test";
import assert from "node:assert/strict";
import { compareHistories, projectSavings, rebalanceContributions } from "./portfolio-tools.js";

test("projects end-of-month contributions and rejects invalid rates", () => {
  assert.deepEqual(projectSavings({ initial: 1000, monthly: 100, annualRate: 0, years: 1 }), { value: 2200, contributions: 2200 });
  assert.throws(() => projectSavings({ initial: 0, monthly: 1, annualRate: -100, years: 1 }));
});

test("allocates contributions to underweight positions and identifies unreachable targets", () => {
  const result = rebalanceContributions([{ value: 80, target: 50 }, { value: 20, target: 50 }], 20);
  assert.deepEqual(result.allocations, [0, 20]);
  assert.equal(result.achievable, false);
  assert.throws(() => rebalanceContributions([{ value: 10, target: 20 }], 5));
});

test("compares common dates without treating missing prices as zero", () => {
  const data = compareHistories([
    { ticker: "A", prices: [{ date: "2025-01-01", adjustedPrice: 100 }, { date: "2025-02-01", adjustedPrice: 80 }, { date: "2025-03-01", adjustedPrice: 120 }] },
    { ticker: "B", prices: [{ date: "2025-01-01", adjustedPrice: 10 }, { date: "2025-02-01", adjustedPrice: 20 }, { date: "2025-04-01", adjustedPrice: 30 }] },
  ]);
  assert.deepEqual(data[0].dates, ["2025-01-01", "2025-02-01"]);
  assert.deepEqual(data[1].normalized, [100, 200]);
  assert.ok(Math.abs(data[0].maxDrawdown + 20) < 1e-10);
  assert.throws(() => compareHistories([{ prices: [] }, { prices: [] }]));
  assert.throws(() => compareHistories([
    { prices: [{ date: "2025-01-01", price: 100 }, { date: "2025-02-01", price: 110 }] },
    { prices: [{ date: "2025-01-01", adjustedPrice: 100 }, { date: "2025-02-01", adjustedPrice: 110 }] },
  ]), /Insufficient/);
});
