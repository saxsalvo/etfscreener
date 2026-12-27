export function safeCell(value) {
  const text = String(value);
  const escaped = /^['\t\r\n]|^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${escaped.replaceAll('"', '""')}"`;
}

function unescapeCell(value) {
  return /^'(['\t\r\n]|\s*[=+\-@])/.test(value) ? value.slice(1) : value;
}

export function watchlistToCsv(items) {
  return ["ticker,note", ...items.map((item) => `${safeCell(item.ticker)},${safeCell(item.note)}`)].join("\r\n");
}

export function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i += 1; }
      else if (c === '"') { quoted = false; closed = true; }
      else value += c;
    } else if (c === '"' && !value && !closed) {
      quoted = true;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(unescapeCell(value));
      value = "";
      closed = false;
      if (c !== ",") {
        if (c === "\r" && text[i + 1] === "\n") i += 1;
        rows.push(row);
        row = [];
      }
    } else {
      if (closed || c === '"') throw new Error("CSV non valido");
      value += c;
    }
  }
  if (quoted) throw new Error("CSV non valido");
  if (row.length || value || closed) rows.push([...row, unescapeCell(value)]);
  return rows;
}

export function watchlistFromCsv(text) {
  const rows = parseCsvRows(text);
  if (rows[0]?.[0]?.replace(/^\uFEFF/, "") !== "ticker" || rows[0]?.[1] !== "note" || rows[0]?.length !== 2) throw new Error("CSV: intestazione ticker,note richiesta");
  return rows.slice(1).map((cells) => {
    if (cells.length !== 2) throw new Error("CSV: numero di colonne non valido");
    return { ticker: cells[0], note: cells[1] };
  });
}

export function validateWatchlistItems(items, allowedTickers) {
  if (!Array.isArray(items) || items.length > 2000) throw new Error("Elenco watchlist non valido");
  const allowed = new Set(allowedTickers);
  const seen = new Set();
  return items.map((item) => {
    if (!item || typeof item.ticker !== "string" || typeof item.note !== "string" || item.note.length > 10000) throw new Error("Voce watchlist non valida");
    const ticker = item.ticker.trim().toUpperCase();
    if (!allowed.has(ticker) || seen.has(ticker)) throw new Error(`Ticker sconosciuto o duplicato: ${ticker}`);
    seen.add(ticker);
    return { ticker, note: item.note };
  });
}
