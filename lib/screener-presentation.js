import { knownFund, validIsin } from "./fund-identities.js";

const CASH = new Set(["XEON.DE", "CSH2.L", "BIL", "SHV", "SGOV", "GBIL", "CLIP"]);
const CURRENCY = new Set(["FXA", "FXB", "FXC", "FXE", "FXF", "FXY", "UUP", "UDN", "USDU", "CYB", "CEW"]);
const GOLD = new Set(["GLD", "IAU", "GLDM", "SGOL", "BAR", "OUNZ", "IAUM", "IGLN.L", "EGLN.L", "PHAU.MI", "SGLD.MI"]);
const EQUITY_CATEGORIES = new Set(["broadMarketUS", "international", "sectorSPDR", "sectorVanguard", "industry", "factor", "dividendValue", "reit", "extendedInternational", "extendedReit", "extendedFactorSmartBeta"]);
const BOND_CATEGORIES = new Set(["bonds", "treasury", "inflationBonds", "corporateBonds", "municipalBonds", "extendedBonds"]);
const AMBIGUOUS_CATEGORIES = new Set(["leveragedInverse", "extendedLeveragedInverse", "volatility", "crypto", "allocation", "commodities", "extendedCommoditiesCurrency"]);

export function screenerGroup(row) {
  const ticker = String(row.ticker || "").toUpperCase();
  if (CASH.has(ticker)) return "cash";
  if (CURRENCY.has(ticker)) return "currency";
  if (GOLD.has(ticker)) return "gold";
  const fund = knownFund(ticker);
  if (fund && (!row.isin || row.isin.toUpperCase() === fund.isin)) return fund.assetClass;
  const categories = row.categories || [];
  if (categories.some((category) => AMBIGUOUS_CATEGORIES.has(category))) return "other";
  const equity = categories.some((category) => EQUITY_CATEGORIES.has(category));
  const bonds = categories.some((category) => BOND_CATEGORIES.has(category));
  return equity === bonds ? "other" : equity ? "equity" : "bonds";
}

export function trendStrength(row) {
  const values = [row.price, row.sma20, row.sma50, row.sma200];
  if (!values.every((value) => typeof value === "number" && Number.isFinite(value) && value > 0)) {
    return { score: null, label: "unavailable", comparisons: [] };
  }
  const comparisons = values.slice(1).map((average) => row.price > average);
  const above = comparisons.filter(Boolean).length;
  return {
    score: Math.round(above * 100 / 3),
    label: above === 3 ? "positive" : above === 0 ? "weak" : "neutral",
    comparisons,
  };
}

export function listingIdentity(row) {
  const reported = typeof row.isin === "string" ? row.isin.trim().toUpperCase() : "";
  const fund = knownFund(String(row.ticker || "").toUpperCase());
  if (reported && (!validIsin(reported) || (fund && reported !== fund.isin))) return null;
  return reported || fund?.isin || null;
}

export function fundFacts(row) {
  const ticker = String(row.ticker || "").toUpperCase();
  const known = knownFund(ticker);
  const fund = known && listingIdentity(row) === known.isin ? known : null;
  const accumulation = fund && (/\baccumulation\b/i.test(fund.name) || /\(acc\)/i.test(fund.name));
  return {
    group: screenerGroup(row),
    isin: listingIdentity(row),
    distribution: fund?.distribution ?? (accumulation ? "accumulation" : null),
    replication: fund?.replication ?? null,
    domicile: fund?.domicile ?? null,
    ucits: fund?.ucits ?? null,
    source: fund?.source || null,
  };
}

// Keep the first matching listing and its own metrics; never merge market data.
export function groupListings(rows) {
  const groups = new Map();
  const result = [];
  for (const row of rows) {
    const identity = listingIdentity(row);
    if (identity && groups.has(identity)) {
      groups.get(identity).listings.push(row);
    } else {
      const representative = { ...row, listings: [row] };
      if (identity) groups.set(identity, representative);
      result.push(representative);
    }
  }
  return result;
}
