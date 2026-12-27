import test from "node:test";
import assert from "node:assert/strict";
import { benchmarkReturn, evaluateLedger, ledgerFromCsv, ledgerFromJson, ledgerToCsv, validateLedger, xirr } from "./portfolio-ledger.js";

const ledger = {
  version: 1,
  accounts: [{ id: "a", name: "Primo" }, { id: "b", name: "Secondo" }],
  transactions: [
    { id: "1", account: "a", date: "2023-12-29", type: "deposit", currency: "USD", amount: 1100 },
    { id: "2", account: "a", date: "2023-12-29", type: "buy", currency: "USD", amount: 1000, ticker: "SPY", quantity: 10, fee: 10 },
    { id: "3", account: "a", date: "2023-12-29", type: "transfer", currency: "USD", amount: 50, toAccount: "b" },
    { id: "4", account: "b", date: "2024-06-30", type: "dividend", currency: "USD", amount: 20 },
    { id: "5", account: "b", date: "2024-06-30", type: "tax", currency: "USD", amount: 5 },
  ],
};

test("local ledger CSV and JSON roundtrip, with formulas escaped and invalid input rejected", () => {
  const data = validateLedger(ledger);
  data.accounts[0].name = '=Account, "test"';
  const csv = ledgerToCsv(data);
  assert.match(csv, /"'=Account/);
  assert.deepEqual(ledgerFromCsv(csv), data);
  assert.deepEqual(ledgerFromJson(JSON.stringify(data)), data);
  assert.throws(() => ledgerFromCsv(csv + '\r\n"broken"'));
  assert.throws(() => validateLedger({ ...data, transactions: [...data.transactions, data.transactions[0]] }));
  assert.throws(() => ledgerFromJson(JSON.stringify({ ...data, version: 2 })));
});

test("handles reported splits and reconstructs nominal historical values without dividend adjustment", () => {
  const data = { version: 1, accounts: [{ id: "a", name: "A" }], transactions: [
    { id: "d", account: "a", date: "2024-01-30", type: "deposit", currency: "EUR", amount: 100 },
    { id: "b", account: "a", date: "2024-01-30", type: "buy", currency: "EUR", amount: 100, ticker: "TEST", quantity: 1 },
  ] };
  const history = { currency: "EUR", splits: ["2024-02-01"], splitEvents: [{ date: "2024-02-01", numerator: 2, denominator: 1 }],
    prices: [{ date: "2024-01-30", closePrice: 50 }, { date: "2024-01-31", closePrice: 50 }, { date: "2024-02-01", closePrice: 50 }, { date: "2024-02-02", closePrice: 55 }] };
  const result = evaluateLedger(data, { TEST: history }, [], "2024-02-02");
  assert.equal(result.states[0].value, 100);
  assert.equal(result.latest.value, 110);
  assert.ok(Math.abs(result.twr - 0.1) < 1e-10);
  assert.throws(() => evaluateLedger(data, { TEST: { ...history, splitEvents: [] } }, [], "2024-02-02"), /rapporto non verificabile/);
});

test("reconstructs reverse and subsequent splits around the valuation date", () => {
  const data = { version: 1, accounts: [{ id: "a", name: "A" }], transactions: [
    { id: "d", account: "a", date: "2024-01-30", type: "deposit", currency: "EUR", amount: 400 },
    { id: "b", account: "a", date: "2024-01-30", type: "buy", currency: "EUR", amount: 400, ticker: "TEST", quantity: 4 },
  ] };
  const history = { currency: "EUR", splits: ["2024-02-01", "2024-04-01"], splitEvents: [
    { date: "2024-02-01", numerator: 1, denominator: 4 }, { date: "2024-04-01", numerator: 2, denominator: 1 },
  ], prices: ["2024-01-30", "2024-01-31", "2024-02-01", "2024-02-29", "2024-03-02"].map((date) => ({ date, closePrice: 200 })) };
  const result = evaluateLedger(data, { TEST: history }, [], "2024-03-02");
  assert.equal(result.states[0].value, 400);
  assert.equal(result.latest.value, 400);
  assert.equal(result.twr, 0);
});

test("time-weighted return separates external flows and uses EUR-converted benchmark quotes", () => {
  const data = { version: 1, accounts: [{ id: "a", name: "A" }], transactions: [
    { id: "1", account: "a", date: "2024-01-01", type: "deposit", currency: "EUR", amount: 100 },
    { id: "2", account: "a", date: "2024-01-01", type: "buy", currency: "EUR", amount: 100, ticker: "A", quantity: 1 },
    { id: "3", account: "a", date: "2024-01-03", type: "deposit", currency: "EUR", amount: 100 },
  ] };
  const history = { currency: "EUR", prices: [
    { date: "2024-01-01", closePrice: 100 }, { date: "2024-01-02", closePrice: 110 },
    { date: "2024-01-03", closePrice: 110 }, { date: "2024-01-04", closePrice: 121 },
  ] };
  const result = evaluateLedger(data, { A: history }, [], "2024-01-04");
  assert.ok(Math.abs(result.twr - (1.1 * (221 / 210) - 1)) < 1e-10);
  const reference = benchmarkReturn({ currency: "USD", prices: [
    { date: "2024-01-01", adjustedPrice: 100 }, { date: "2024-01-04", adjustedPrice: 120 },
  ] }, [{ date: "2024-01-01", rates: { USD: 1 } }, { date: "2024-01-04", rates: { USD: 1.2 } }], "2024-01-01", "2024-01-04");
  assert.ok(Math.abs(reference.value) < 1e-10);
});

test("XIRR handles dated cashflows and refuses ambiguous sign patterns", () => {
  assert.ok(Math.abs(xirr([{ date: "2023-01-01", amount: -100 }, { date: "2024-01-01", amount: 110 }]) - 0.1) < 1e-8);
  assert.equal(xirr([{ date: "2023-01-01", amount: -100 }, { date: "2023-06-01", amount: 200 }, { date: "2023-07-01", amount: -100 }, { date: "2024-01-01", amount: 20 }]), null);
});

test("evaluates multi-account cash, internal transfers, explicit fees, dividends and ECB conversion", () => {
  const days = ["2023-12-29", "2024-01-31", "2024-02-29", "2024-03-31", "2024-04-30", "2024-05-31", "2024-06-30"];
  const prices = days.map((date) => ({ date, closePrice: 110 }));
  const rates = days.map((date) => ({ date, rates: { USD: 1.1 } }));
  const result = evaluateLedger(ledger, { SPY: { currency: "USD", prices } }, rates, "2024-06-30");
  assert.ok(Math.abs(result.latest.value - 1205 / 1.1) < 1e-8);
  assert.ok(Math.abs(result.latest.assets.SPY - 1000) < 1e-8);
  assert.equal(result.states.length, 7);
  assert.ok(result.irr > 0);
  assert.throws(() => evaluateLedger(ledger, {}, rates, "2024-06-30"), /quotazione/);
  assert.throws(() => evaluateLedger(ledger, { SPY: { currency: "USD", prices } }, [], "2024-06-30"), /Cambio/);
  assert.throws(() => evaluateLedger(ledger, { SPY: { currency: "USD", prices, splits: ["2024-01-02"] } }, rates, "2024-06-30"), /Split/);
  assert.throws(() => evaluateLedger(ledger, { SPY: { currency: "USD", prices: prices.map(({ date }) => ({ date, price: 110 })) } }, rates, "2024-06-30"), /chiusura/);
  const bad = { ...ledger, transactions: [{ ...ledger.transactions[1] }] };
  assert.throws(() => evaluateLedger(bad, { SPY: { currency: "USD", prices } }, rates, "2024-06-30"), /Liquidità/);
});
