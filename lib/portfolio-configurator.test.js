import test from "node:test";
import assert from "node:assert/strict";
import { analyzeHoldings, describeIdentifier, illustrativeScenario, validIsin } from "./portfolio-configurator.js";

test("validates ISINs, identifies known share classes and leaves other valid ISINs unresolved", () => {
  assert.equal(validIsin("IE00BK5BQT80"), true);
  assert.equal(validIsin("IE00BK5BQT81"), false);
  assert.equal(describeIdentifier(" ie00bdbrdm35 ").fund.ticker, "AGGH.MI");
  assert.equal(describeIdentifier("US78462F1030").fund, null);
  assert.throws(() => describeIdentifier("IE00BK5BQT81"));
  assert.throws(() => describeIdentifier("IE00BK5BQT8O"));
});

test("calculates declared weights, including unknown exposure, and rejects duplicate aliases and invalid values", () => {
  const result = analyzeHoldings([
    { identifier: "VWCE.MI", value: 300, assetClass: "equity" },
    { identifier: "US78462F1030", value: 100, assetClass: "unknown" },
  ]);
  assert.equal(result.positions[0].weight, 75);
  assert.equal(result.allocation.unknown, 25);
  assert.throws(() => analyzeHoldings([
    { identifier: "VWCE.MI", value: 1, assetClass: "equity" },
    { identifier: "IE00BK5BQT80", value: 1, assetClass: "equity" },
  ]));
  assert.throws(() => analyzeHoldings([{ identifier: "SPY", value: 0, assetClass: "equity" }]));
  assert.throws(() => analyzeHoldings([{ identifier: "SPY", value: 1, assetClass: "" }]));
});

test("scenario is withheld for short horizons or an uncertain reserve; it follows the published example rules", () => {
  const answers = { age: 30, horizon: "long", risk: "high", loss: "large", reserve: "yes", income: "variable", knowledge: "beginner", objective: "growth" };
  assert.equal(illustrativeScenario(answers).scenario, "dynamic");
  assert.equal(illustrativeScenario({ ...answers, loss: "small" }).scenario, "cautious");
  assert.equal(illustrativeScenario({ ...answers, horizon: "medium" }).scenario, "balanced");
  assert.equal(illustrativeScenario({ ...answers, horizon: "short" }).reason, "short");
  assert.equal(illustrativeScenario({ ...answers, reserve: "unsure" }).reason, "reserve");
  assert.throws(() => illustrativeScenario({ ...answers, age: 17 }));
});
