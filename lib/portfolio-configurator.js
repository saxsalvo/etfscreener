import { ALL_FAMOUS_ETF_TICKERS } from "./etfs.js";

// These identify share classes, not all of their exchange listings.
export const EXAMPLE_FUNDS = [
  { isin: "IE00BK5BQT80", ticker: "VWCE.MI", key: "world" },
  { isin: "IE00BDBRDM35", ticker: "AGGH.MI", key: "bonds" },
  { isin: "IE00BKM4GZ66", ticker: "EIMI.MI", key: "emerging" },
];

const catalog = new Set(ALL_FAMOUS_ETF_TICKERS);
const classes = ["equity", "bonds", "cash", "other", "unknown"];

export function validIsin(isin) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return false;
  const digits = [...isin].map((character) => /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character).join("");
  return [...digits].reverse().reduce((sum, digit, index) => {
    const number = Number(digit) * 2;
    return sum + (index % 2 ? Math.floor(number / 10) + number % 10 : Number(digit));
  }, 0) % 10 === 0;
}

export function describeIdentifier(input) {
  const id = input.trim().toUpperCase();
  if (!id) throw new Error("identifier");
  const looksLikeIsin = !catalog.has(id) && /^[A-Z]{2}[A-Z0-9]{10}$/.test(id);
  if (looksLikeIsin && !validIsin(id)) throw new Error("isin");
  if (!looksLikeIsin && !/^[A-Z0-9][A-Z0-9.^=-]{0,19}$/.test(id)) throw new Error("identifier");
  const fund = EXAMPLE_FUNDS.find((item) => item.isin === id || item.ticker === id);
  return { id, isin: looksLikeIsin, fund: fund || null, inCatalog: catalog.has(id), identity: fund?.isin || id };
}

export function analyzeHoldings(holdings) {
  if (!Array.isArray(holdings) || !holdings.length || holdings.length > 30) throw new Error("holdings");
  const seen = new Set();
  const positions = holdings.map((holding) => {
    const identifier = describeIdentifier(holding.identifier);
    if (seen.has(identifier.identity)) throw new Error("duplicate");
    seen.add(identifier.identity);
    if (!classes.includes(holding.assetClass) || typeof holding.value !== "number" ||
        !Number.isFinite(holding.value) || holding.value <= 0) throw new Error("value");
    return { ...identifier, assetClass: holding.assetClass, value: holding.value };
  });
  const total = positions.reduce((sum, holding) => sum + holding.value, 0);
  if (!Number.isFinite(total)) throw new Error("value");
  const allocation = Object.fromEntries(classes.map((key) => [key, 0]));
  for (const holding of positions) allocation[holding.assetClass] += holding.value / total * 100;
  return { positions: positions.map((holding) => ({ ...holding, weight: holding.value / total * 100 })), allocation };
}

export function illustrativeScenario(answers) {
  const { age, horizon, risk, loss, reserve, income, knowledge, objective } = answers;
  if (!Number.isInteger(age) || age < 18 || age > 120 ||
      !["short", "medium", "long"].includes(horizon) ||
      !["low", "medium", "high"].includes(risk) ||
      !["small", "moderate", "large"].includes(loss) ||
      !["yes", "no", "unsure"].includes(reserve) ||
      !["stable", "variable", "unsure"].includes(income) ||
      !["beginner", "some", "experienced"].includes(knowledge) ||
      !["growth", "income", "preserve"].includes(objective)) throw new Error("answers");
  if (horizon === "short" || reserve !== "yes") return { scenario: null, reason: horizon === "short" ? "short" : "reserve" };
  const scenario = risk === "low" || loss === "small" || objective === "preserve" ? "cautious"
    : risk === "high" && loss === "large" && horizon === "long" && objective === "growth" ? "dynamic"
      : "balanced";
  return { scenario, reason: null };
}
