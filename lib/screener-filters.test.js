import test from "node:test";
import assert from "node:assert/strict";
import { columnFilterOptions, columnPassesFilter } from "./screener-filters.js";

const rows = [
  { ticker: "A", name: "Fund A", categories: ["equity", "global"], currency: "EUR", ter: 0.2, smaCross: { regime: "golden" } },
  { ticker: "B", name: "Fund B", categories: ["equity"], currency: "USD", ter: 0.5, smaCross: { regime: "death" } },
  { ticker: "C", name: "Fund C", categories: ["equity", "global"], currency: "EUR", ter: null, smaCross: null },
];

test("offers values from the current universe that satisfy other active filters", () => {
  const filters = { category: ["global"], ter: { min: "", max: "0.3" } };
  assert.deepEqual(columnFilterOptions(rows, filters, "name"), ["Fund A"]);
  assert.deepEqual(columnFilterOptions(rows, { name: ["Fund A"] }, "name"), ["Fund A", "Fund B", "Fund C"]);
  assert.deepEqual(columnFilterOptions(rows.slice(0, 1), {}, "name"), ["Fund A"]);
});

test("retains unavailable selected values so they can be removed", () => {
  assert.deepEqual(columnFilterOptions(rows, { name: ["Fund B"], currency: ["EUR"] }, "name"), ["Fund A", "Fund C", "Fund B"]);
});

test("filters moving-average cross regimes, including missing values", () => {
  assert.deepEqual(columnFilterOptions(rows, {}, "smaCross"), ["golden", "death", "unavailable"]);
  assert.equal(columnPassesFilter("smaCross", ["golden"], rows[0]), true);
  assert.equal(columnPassesFilter("smaCross", ["golden"], rows[1]), false);
  assert.equal(columnPassesFilter("smaCross", ["unavailable"], rows[2]), true);
});
