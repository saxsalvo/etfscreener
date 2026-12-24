import test from "node:test";
import assert from "node:assert/strict";
import { parseTickerSelection } from "./etf-selection.js";

test("explicit ETF selections normalize and deduplicate catalog tickers", () => {
  assert.deepEqual(parseTickerSelection("spy, IEAC.MI,spy"), ["SPY", "IEAC.MI"]);
});

test("explicit ETF selections reject unknown, empty or oversized requests", () => {
  assert.throws(() => parseTickerSelection("SPY,NOT_A_TICKER"));
  assert.throws(() => parseTickerSelection(""));
  assert.throws(() => parseTickerSelection(Array(51).fill("SPY").join(",")));
});
