import test from "node:test";
import assert from "node:assert/strict";
import { isKnownLeveraged, screeningInsights } from "./screening-insights.js";

test("signals require actual values at their documented thresholds", () => {
  assert.deepEqual(screeningInsights({ rsi14: null, relativeVolume: null, distance52wHigh: null }), []);
  assert.equal(screeningInsights({ rsi14: 29, relativeVolume: 1.5, distance52wHigh: -5 }).length, 3);
  assert.equal(screeningInsights({ rsi14: 30, relativeVolume: 1.49, distance52wHigh: -5.01 }).length, 0);
});

test("only flags explicitly categorized leveraged or inverse products", () => {
  assert.equal(isKnownLeveraged({ categories: ["extendedLeveragedInverse"] }), true);
  assert.equal(isKnownLeveraged({ categories: ["liquidGlobalEtfs"] }), false);
});
