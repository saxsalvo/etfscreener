import test from "node:test";
import assert from "node:assert/strict";
import { fundFacts, groupListings, listingIdentity, screenerGroup, trendStrength } from "./screener-presentation.js";

test("keeps cash, currencies and bullion apart from equity rankings", () => {
  assert.equal(screenerGroup({ ticker: "XEON.DE", categories: ["bonds"] }), "cash");
  assert.equal(screenerGroup({ ticker: "FXE", categories: ["extendedCommoditiesCurrency"] }), "currency");
  assert.equal(screenerGroup({ ticker: "GLD", categories: ["gold"] }), "gold");
  assert.equal(screenerGroup({ ticker: "GDX", categories: ["industry", "gold"] }), "equity");
  assert.equal(screenerGroup({ ticker: "SMEA.MI", categories: ["europeUCITS"] }), "equity");
  assert.equal(screenerGroup({ ticker: "UNKNOWN", categories: ["europeUCITS"] }), "other");
  assert.equal(screenerGroup({ ticker: "MIXED", categories: ["bonds", "industry"] }), "other");
  assert.equal(screenerGroup({ ticker: "LEVERAGED", categories: ["industry", "leveragedInverse"] }), "other");
});

test("fund facts never assign a known fund's source to conflicting ISINs", () => {
  assert.equal(fundFacts({ ticker: "EUNK.DE" }).distribution, "accumulation");
  assert.equal(fundFacts({ ticker: "EUNK.DE", isin: "IE00B5BMR087" }).source, null);
  assert.equal(fundFacts({ ticker: "UNKNOWN" }).distribution, null);
  assert.equal(fundFacts({ ticker: "UNKNOWN" }).replication, null);
});

test("uses sourced physical gold facts for verified listings, not conflicting ISINs", () => {
  const facts = fundFacts({ ticker: "EGLN.L" });
  assert.equal(facts.isin, "IE00B4ND3602");
  assert.equal(facts.replication, "physical");
  assert.equal(facts.distribution, "none");
  assert.equal(facts.domicile, "Ireland");
  assert.equal(facts.ucits, false);
  assert.match(facts.source, /ishares\.com/);
  assert.equal(listingIdentity({ ticker: "IGLN.L" }), facts.isin);
  const conflicting = fundFacts({ ticker: "EGLN.L", isin: "IE00B5BMR087" });
  assert.equal(conflicting.isin, null);
  assert.equal(conflicting.replication, null);
  assert.equal(conflicting.source, null);
});

test("trend requires all three averages and describes their relationship to price", () => {
  assert.deepEqual(trendStrength({ price: 100, sma20: 99, sma50: 98, sma200: 97 }), { score: 100, label: "positive", comparisons: [true, true, true] });
  assert.deepEqual(trendStrength({ price: 100, sma20: 99, sma50: 101, sma200: 100 }), { score: 33, label: "neutral", comparisons: [true, false, false] });
  assert.equal(trendStrength({ price: 100, sma20: 101, sma50: 102, sma200: 103 }).label, "weak");
  assert.equal(trendStrength({ price: 100, sma20: 99, sma50: 98, sma200: null }).score, null);
});

test("groups verified share classes without merging or misidentifying listings", () => {
  const rows = [
    { ticker: "EUNK.DE", name: "Fund", price: 100, currency: "EUR", exchange: "XETRA" },
    { ticker: "SMEA.MI", name: "Fund", price: 90, currency: "EUR", exchange: "Milan" },
    { ticker: "OTHER", name: "Fund", price: 80 },
    { ticker: "DIFFERENT", isin: "IE00B5BMR087", name: "Fund", price: 70 },
    { ticker: "SXR8.DE", isin: "IE00B4K48X80", name: "Fund", price: 60 },
  ];
  const grouped = groupListings(rows);
  assert.equal(grouped.length, 4);
  assert.equal(grouped[0].ticker, "EUNK.DE");
  assert.equal(grouped[0].price, 100);
  assert.deepEqual(grouped[0].listings.map((item) => [item.ticker, item.price]), [["EUNK.DE", 100], ["SMEA.MI", 90]]);
  assert.equal(listingIdentity(rows[4]), null);
  assert.equal(listingIdentity({ ticker: "X", isin: "IE00B4K48X81" }), null);
  assert.equal(groupListings(rows.slice(1, 2))[0].ticker, "SMEA.MI");
});
