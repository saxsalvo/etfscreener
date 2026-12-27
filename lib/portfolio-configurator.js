import { ALL_FAMOUS_ETF_TICKERS, getTickerCategories } from "./etfs.js";
import verifiedTickers from "../etf_verification_results.json" with { type: "json" };
import { parseCsvRows, safeCell } from "./watchlist-transfer.js";

// These identify share classes, not all of their exchange listings.
export const EXAMPLE_FUNDS = [
  { isin: "IE00BK5BQT80", ticker: "VWCE.MI", key: "world", name: "Vanguard FTSE All-World UCITS ETF USD Accumulation", assetClass: "equity", source: "https://www.borsaitaliana.it/borsa/etf/dettaglio.html?isin=IE00BK5BQT80" },
  { isin: "IE00BDBRDM35", ticker: "AGGH.MI", key: "bonds", name: "iShares Core Global Aggregate Bond UCITS ETF EUR Hedged (Acc)", assetClass: "bonds", source: "https://www.ishares.com/de/privatanleger/de/produkte/291770/" },
  { isin: "IE00BKM4GZ66", ticker: "EIMI.MI", key: "emerging", name: "iShares Core MSCI EM IMI UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/it/investitori-privati/it/prodotti/264659/" },
  { isin: "IE00B4L5Y983", ticker: "SWDA.MI", aliases: ["SWDA.L"], key: "developed", name: "iShares Core MSCI World UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/nl/professionele-beleggers/nl/producten/251882/" },
  { isin: "IE00B5BMR087", ticker: "SXR8.DE", aliases: ["CSPX.L"], key: "sp500", name: "iShares Core S&P 500 UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/uk/individual/en/products/253743/fund" },
  { isin: "IE00BF4RFH31", ticker: "IUSN.DE", aliases: ["WSML.L"], key: "smallcap", name: "iShares MSCI World Small Cap UCITS ETF USD (Acc)", assetClass: "equity", source: "https://www.ishares.com/de/professionelle-anleger/de/produkte/296576/" },
];

const catalog = new Set(ALL_FAMOUS_ETF_TICKERS);
const classes = ["equity", "bonds", "cash", "other", "unknown"];
const names = new Map(verifiedTickers.filter((item) => item.ok && item.name && catalog.has(item.ticker)).map((item) => [item.ticker, item.name]));
const bondGroups = new Set(["bonds", "treasury", "inflationBonds", "corporateBonds", "municipalBonds", "extendedBonds"]);
const equityGroups = new Set(["broadMarketUS", "international", "sectorSPDR", "sectorVanguard", "factor", "extendedInternational", "extendedFactorSmartBeta"]);
const ambiguousGroups = new Set(["leveragedInverse", "extendedLeveragedInverse", "crypto", "volatility", "allocation", "income", "commodities", "extendedCommoditiesCurrency"]);

export function searchInstruments(query) {
  const term = query.trim().toUpperCase();
  if (term.length < 2) return [];
  const matches = [];
  const searchTickers = new Set([...ALL_FAMOUS_ETF_TICKERS, ...EXAMPLE_FUNDS.flatMap((item) => [item.ticker, ...(item.aliases || [])])]);
  for (const ticker of searchTickers) {
    const fund = EXAMPLE_FUNDS.find((item) => item.ticker === ticker || item.aliases?.includes(ticker));
    const name = fund?.name || names.get(ticker) || "";
    if (!ticker.includes(term) && !name.toUpperCase().includes(term) && !fund?.isin.includes(term)) continue;
    const categories = getTickerCategories(ticker);
    const bonds = categories.some((category) => bondGroups.has(category));
    const equity = categories.some((category) => equityGroups.has(category));
    const ambiguous = categories.some((category) => ambiguousGroups.has(category));
    const assetClass = fund?.assetClass || (!ambiguous && bonds !== equity ? bonds ? "bonds" : "equity" : "");
    matches.push({ ticker, name, isin: fund?.isin || "", assetClass,
      rank: ticker === term || fund?.isin === term ? 0 : ticker.startsWith(term) ? 1 : 2 });
  }
  return matches.sort((a, b) => a.rank - b.rank || a.ticker.localeCompare(b.ticker)).slice(0, 12);
}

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
  const fund = EXAMPLE_FUNDS.find((item) => item.isin === id || item.ticker === id || item.aliases?.includes(id));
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
    const name = (holding.name || "").trim();
    const currency = (holding.currency || "").trim().toUpperCase();
    const ter = holding.ter == null || String(holding.ter).trim() === "" ? null : Number(holding.ter);
    if (name.length > 200 || (currency && !/^[A-Z]{3}$/.test(currency)) ||
        (ter != null && (!Number.isFinite(ter) || ter < 0 || ter > 100))) throw new Error("metadata");
    return { ...identifier, name, assetClass: holding.assetClass, value: holding.value, ter, currency };
  });
  const total = positions.reduce((sum, holding) => sum + holding.value, 0);
  if (!Number.isFinite(total)) throw new Error("value");
  const allocation = Object.fromEntries(classes.map((key) => [key, 0]));
  for (const holding of positions) allocation[holding.assetClass] += holding.value / total * 100;
  const positionsWithWeight = positions.map((holding) => ({ ...holding, weight: holding.value / total * 100 }));
  const covered = positions.filter((holding) => holding.ter != null);
  const coveredValue = covered.reduce((sum, holding) => sum + holding.value, 0);
  const currencies = {};
  for (const position of positionsWithWeight) currencies[position.currency || "unknown"] = (currencies[position.currency || "unknown"] || 0) + position.weight;
  return { positions: positionsWithWeight, allocation, largest: Math.max(...positionsWithWeight.map((position) => position.weight)),
    ter: { coverage: coveredValue / total * 100, average: coveredValue ? covered.reduce((sum, holding) => sum + holding.ter * (holding.value / coveredValue), 0) : null },
    currencies };
}

export function comparePortfolioAllocation(analysis, equity) {
  if (!analysis || !Number.isFinite(equity) || equity < 0 || equity > 100) throw new Error("comparison");
  return classes.map((key) => ({ key, actual: analysis.allocation[key], example: key === "equity" ? equity : key === "bonds" ? 100 - equity : 0,
    difference: analysis.allocation[key] - (key === "equity" ? equity : key === "bonds" ? 100 - equity : 0) }));
}

const csvColumns = ["identifier", "name", "value", "assetClass", "ter", "currency"];

export function portfolioToCsv(holdings) {
  analyzeHoldings(holdings.map((item) => ({ ...item, value: Number(item.value) })));
  return [csvColumns.join(","), ...holdings.map((item) => csvColumns.map((key) => safeCell(item[key] ?? "")).join(","))].join("\r\n");
}

export function portfolioFromCsv(text) {
  if (typeof text !== "string" || text.length > 100000) throw new Error("File troppo grande");
  const rows = parseCsvRows(text);
  if (rows[0]?.[0]?.replace(/^\uFEFF/, "") !== csvColumns[0] || rows[0].length !== csvColumns.length ||
      csvColumns.some((column, index) => rows[0][index]?.replace(/^\uFEFF/, "") !== column)) throw new Error("Intestazione CSV non valida");
  if (rows.length < 2 || rows.length > 31) throw new Error("Numero di posizioni non valido");
  const holdings = rows.slice(1).map((cells) => {
    if (cells.length !== csvColumns.length || !cells[2].trim()) throw new Error("Riga CSV non valida");
    return Object.fromEntries(csvColumns.map((column, index) => [column, cells[index]]));
  });
  analyzeHoldings(holdings.map((item) => ({ ...item, value: Number(item.value) })));
  return holdings;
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
  const warnings = [];
  if (horizon === "short" && risk === "high") warnings.push("short_high");
  if (reserve !== "yes") warnings.push(reserve === "no" ? "no_reserve" : "uncertain_reserve");
  if (risk === "high" && loss === "small") warnings.push("risk_loss");
  if (horizon === "short" || reserve !== "yes") return { scenario: null, reason: horizon === "short" ? "short" : "reserve", drivers: [], warnings };
  const scenario = risk === "low" || loss === "small" || objective === "preserve" ? "cautious"
    : risk === "high" && loss === "large" && horizon === "long" && objective === "growth" ? "dynamic"
      : "balanced";
  const drivers = scenario === "cautious" ? [risk === "low" && "low_risk", loss === "small" && "small_loss", objective === "preserve" && "preservation"].filter(Boolean)
    : scenario === "dynamic" ? ["dynamic_conditions"] : ["balanced_default"];
  return { scenario, reason: null, drivers, warnings };
}
