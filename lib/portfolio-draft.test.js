import test from "node:test";
import assert from "node:assert/strict";
import { parsePositionDraft } from "./portfolio-draft.js";

test("restores incomplete local drafts and rejects malformed or oversized data", () => {
  const holdings = [{ identifier: "SPY", name: "", value: "", assetClass: "", ter: "", currency: "" }];
  assert.deepEqual(parsePositionDraft(JSON.stringify({ version: 1, holdings })), holdings);
  assert.throws(() => parsePositionDraft(JSON.stringify({ version: 1, holdings: [{ ...holdings[0], assetClass: "invalid" }] })));
  assert.throws(() => parsePositionDraft("x".repeat(100001)));
});
