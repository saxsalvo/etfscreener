import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useScreenerTable } from "./screener-table.js";

function renderTable(data, page, pageSize) {
  let result;
  function Probe() {
    result = useScreenerTable(data, ["ticker"], page, pageSize);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return { ...result, rows: result.rows.map((row) => row.original.ticker) };
}

test("screener pagination preserves the filtered order and clamps the last page", () => {
  const data = ["D", "C", "B", "A", "Z"].map((ticker) => ({ ticker }));
  assert.deepEqual(renderTable(data, 2, 2), { currentPage: 2, pageCount: 3, rows: ["B", "A"] });
  assert.deepEqual(renderTable(data, 9, 2), { currentPage: 3, pageCount: 3, rows: ["Z"] });
});

test("screener pagination supports all results and an empty set", () => {
  const data = [{ ticker: "B" }, { ticker: "A" }];
  assert.deepEqual(renderTable(data, 1, 0), { currentPage: 1, pageCount: 1, rows: ["B", "A"] });
  assert.deepEqual(renderTable([], 2, 0), { currentPage: 1, pageCount: 1, rows: [] });
});
