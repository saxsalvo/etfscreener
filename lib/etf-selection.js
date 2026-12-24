import { ALL_FAMOUS_ETF_TICKERS } from "./etfs.js";

const CATALOG = new Set(ALL_FAMOUS_ETF_TICKERS);

export function parseTickerSelection(value) {
  const tickers = value.split(",").map((ticker) => ticker.trim().toUpperCase());
  if (!tickers.length || tickers.length > 50 || tickers.some((ticker) => !CATALOG.has(ticker))) {
    throw new Error("Seleziona da 1 a 50 ticker presenti nel catalogo");
  }
  return [...new Set(tickers)];
}
