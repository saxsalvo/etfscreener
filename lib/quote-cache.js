const PREFIX = "etf_quote_v1:";
const TTL_MS = 10 * 60 * 1000;

export function readCachedQuotes(storage, tickers, now = Date.now()) {
  const rows = new Map();
  for (const ticker of tickers) {
    const key = PREFIX + ticker;
    const text = storage.getItem(key);
    if (text == null) continue;
    let row;
    try {
      row = JSON.parse(text);
    } catch {
      console.warn(`Invalid cached quote for ${ticker}; removing it.`);
      storage.removeItem(key);
      continue;
    }
    const fetched = Date.parse(row?.fetchedAt);
    if (row?.ok !== true || row.ticker !== ticker || !Number.isFinite(fetched) || fetched > now || now - fetched > TTL_MS) {
      storage.removeItem(key);
      continue;
    }
    rows.set(ticker, row);
  }
  return rows;
}

export function saveCachedQuotes(storage, rows) {
  for (const row of rows) {
    const key = PREFIX + row.ticker;
    if (row.ok === true && Number.isFinite(Date.parse(row.fetchedAt))) {
      storage.setItem(key, JSON.stringify(row));
    } else {
      storage.removeItem(key);
    }
  }
}

export function clearCachedQuotes(storage, tickers) {
  for (const ticker of tickers) storage.removeItem(PREFIX + ticker);
}
