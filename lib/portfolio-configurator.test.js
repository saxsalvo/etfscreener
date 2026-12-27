import test from "node:test";
import assert from "node:assert/strict";
import { analyzeHoldings, comparePortfolioAllocation, describeIdentifier, illustrativeScenario, portfolioFromCsv, portfolioToCsv, searchInstruments, validIsin } from "./portfolio-configurator.js";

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
  assert.deepEqual(illustrativeScenario({ ...answers, horizon: "short", reserve: "no" }).warnings, ["short_high", "no_reserve"]);
  assert.deepEqual(illustrativeScenario({ ...answers, loss: "small" }).drivers, ["small_loss"]);
  assert.throws(() => illustrativeScenario({ ...answers, age: 17 }));
});

test("compares all declared classes without assigning unknown exposure to the example", () => {
  const analysis = analyzeHoldings([
    { identifier: "SPY", value: 50, assetClass: "equity", ter: "0.2", currency: "USD" },
    { identifier: "BND", value: 25, assetClass: "bonds", ter: "0.4", currency: "EUR" },
    { identifier: "GLD", value: 25, assetClass: "unknown" },
  ]);
  assert.deepEqual(comparePortfolioAllocation(analysis, 60).map(({ key, difference }) => [key, difference]),
    [["equity", -10], ["bonds", -15], ["cash", 0], ["other", 0], ["unknown", 25]]);
  assert.equal(analysis.largest, 50);
  assert.equal(analysis.ter.coverage, 75);
  assert.ok(Math.abs(analysis.ter.average - 0.2666666667) < 0.00001);
  assert.deepEqual(analysis.currencies, { USD: 50, EUR: 25, unknown: 25 });
  assert.equal(analyzeHoldings([{ identifier: "SPY", value: 1, assetClass: "cash" }]).ter.average, null);
  assert.throws(() => comparePortfolioAllocation(null, 60));
  assert.throws(() => analyzeHoldings([{ identifier: "SPY", value: 1, assetClass: "equity", ter: 101 }]));
  assert.throws(() => analyzeHoldings([{ identifier: "SPY", value: 1, assetClass: "equity", currency: "EURO" }]));
});

test("searches local names, tickers and supported ISINs without guessing leveraged exposures", () => {
  assert.equal(searchInstruments("state street spdr s&p 500")[0].ticker, "SPY");
  assert.equal(searchInstruments("IE00BF4RFH31").some((item) => item.ticker === "IUSN.DE" && item.assetClass === "equity"), true);
  assert.equal(searchInstruments("TQQQ").find((item) => item.ticker === "TQQQ").assetClass, "");
  assert.throws(() => analyzeHoldings([
    { identifier: "SXR8.DE", value: 1, assetClass: "equity" },
    { identifier: "IE00B5BMR087", value: 1, assetClass: "equity" },
  ]));
});

test("portfolio CSV round trips safely and rejects incomplete or malformed files", () => {
  const positions = [
    { identifier: "SPY", name: '=Formula, "test"\nline', value: "100", assetClass: "equity", ter: "0.2", currency: "USD" },
    { identifier: "BND", name: "", value: "50", assetClass: "unknown", ter: "", currency: "" },
  ];
  const csv = portfolioToCsv(positions);
  assert.match(csv, /"'=Formula/);
  assert.deepEqual(portfolioFromCsv(`\uFEFF${csv}`), positions);
  assert.throws(() => portfolioFromCsv(csv.replace('"50"', '"0"')));
  assert.throws(() => portfolioFromCsv(csv + '\r\n"SPY","duplicate","1","cash","",""'));
  assert.throws(() => portfolioFromCsv("identifier,name,value,assetClass,ter,currency\nSPY,\"unclosed"));
  assert.throws(() => portfolioFromCsv("x".repeat(100001)));
});
