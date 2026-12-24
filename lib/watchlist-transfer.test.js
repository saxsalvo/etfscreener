import test from "node:test";
import assert from "node:assert/strict";
import { validateWatchlistItems, watchlistFromCsv, watchlistToCsv } from "./watchlist-transfer.js";

test("CSV safely round trips quotes, newlines and spreadsheet formula prefixes", () => {
  const items = [{ ticker: "VT", note: '=1+2\n"quoted"' }, { ticker: "BND", note: "'literal" }];
  const csv = watchlistToCsv(items);
  assert.ok(csv.includes("\"'=1+2"));
  assert.deepEqual(watchlistFromCsv(csv), items);
});

test("rejects malformed or unknown entries without partial import", () => {
  assert.throws(() => watchlistFromCsv('ticker,note\nVT,"unterminated'));
  assert.throws(() => validateWatchlistItems([{ ticker: "BAD", note: "" }], ["VT"]));
  assert.throws(() => validateWatchlistItems([{ ticker: "VT", note: "" }, { ticker: "vt", note: "" }], ["VT"]));
});
