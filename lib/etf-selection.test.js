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

test("catalog selections use the verified current listing symbols", () => {
  assert.deepEqual(parseTickerSelection("2B7A.DE,2B7C.DE,SPYM,ARTY,SPSM"),
    ["2B7A.DE", "2B7C.DE", "SPYM", "ARTY", "SPSM"]);
  for (const ticker of ["2B7A", "2B7C", "SPLG", "JHMA", "HDRO", "RJA"]) {
    assert.throws(() => parseTickerSelection(ticker));
  }
});
