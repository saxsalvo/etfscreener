export const MARKET_ASSETS = [
  { key: "equities", ticker: "VT" },
  { key: "usEquities", ticker: "SPY" },
  { key: "europeEquities", ticker: "VGK" },
  { key: "pacificEquities", ticker: "VPL" },
  { key: "bonds", ticker: "BND" },
  { key: "euroCorporateBonds", ticker: "IEAC.MI" },
  { key: "gold", ticker: "GLD" },
  { key: "commodities", ticker: "DBC" },
];

export const MARKET_PERIODS = ["weekReturn", "monthReturn", "quarterReturn"];

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function quoteDay(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

export function compareToBenchmark(asset, benchmark, period) {
  const value = asset.row?.[period];
  const reference = benchmark.row?.[period];
  if (!asset.date || !benchmark.date || !finite(value) || !finite(reference)) return "missing";
  if (asset.date !== benchmark.date) return "date";
  if (!asset.row?.currency || !benchmark.row?.currency || asset.row.currency !== benchmark.row.currency) return "currency";
  if (asset.ticker === benchmark.ticker) return "reference";
  const difference = value - reference;
  return difference > 1 ? "ahead" : difference < -1 ? "behind" : "similar";
}

export function getMarketOverview(rows, period) {
  if (!MARKET_PERIODS.includes(period)) throw new Error("Invalid market overview period");
  const byTicker = new Map(rows.filter((row) => row.ok).map((row) => [row.ticker, row]));
  const assets = MARKET_ASSETS.map((asset) => {
    const row = byTicker.get(asset.ticker);
    return { ...asset, row: row || null, date: quoteDay(row?.lastDate) };
  });
  const benchmark = assets[0];
  const comparable = assets
    .filter((asset) => ["reference", "ahead", "behind", "similar"].includes(compareToBenchmark(asset, benchmark, period)))
    .sort((a, b) => b.row[period] - a.row[period]);

  return {
    assets,
    benchmark,
    ranked: comparable.length >= 2 ? comparable : [],
  };
}

export function getWatchlistAlerts(rows, watchlist, settings) {
  const byTicker = new Map(rows.map((row) => [row.ticker, row]));
  const alerts = [];
  const unavailable = [];
  for (const ticker of watchlist) {
    const row = byTicker.get(ticker);
    if (!row?.ok) {
      unavailable.push(ticker);
      continue;
    }
    if (finite(row.dailyReturn) && Math.abs(row.dailyReturn) >= settings.dailyMove) {
      alerts.push({ ticker, type: "dailyMove", value: row.dailyReturn, date: quoteDay(row.lastDate) });
    }
    if (finite(row.ter) && row.ter >= settings.maxTer) {
      alerts.push({ ticker, type: "ter", value: row.ter, date: quoteDay(row.lastDate) });
    }
  }
  return { alerts, unavailable };
}
