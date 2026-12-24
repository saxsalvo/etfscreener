import test from "node:test";
import assert from "node:assert/strict";
import { FAMOUS_ETFS } from "./etfs.js";
import { categoryLabel } from "./category-labels.js";

test("catalog categories have readable distinct labels in both languages", () => {
  for (const lang of ["it", "en"]) {
    const labels = Object.keys(FAMOUS_ETFS).map((key) => categoryLabel(key, lang));
    assert.equal(new Set(labels).size, labels.length);
    for (const [index, key] of Object.keys(FAMOUS_ETFS).entries()) assert.notEqual(labels[index], key);
  }
});
