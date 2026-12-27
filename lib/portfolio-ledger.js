import { parseCsvRows, safeCell } from "./watchlist-transfer.js";

const TYPES = new Set(["deposit", "withdrawal", "buy", "sell", "dividend", "fee", "tax", "transfer"]);
const COLUMNS = ["record", "id", "name", "account", "date", "type", "currency", "amount", "ticker", "quantity", "fee", "tax", "toAccount"];

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function numeric(value, allowZero = true) {
  if (value === "" || value == null || !Number.isFinite(Number(value)) || Number(value) < 0 || (!allowZero && Number(value) === 0)) throw new Error("Importo o quantità non validi");
  return Number(value);
}

export function validateLedger(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.accounts) || !Array.isArray(input.transactions) ||
      input.accounts.length > 50 || input.transactions.length > 5000) throw new Error("Registro non valido");
  const ids = new Set();
  const accounts = input.accounts.map((account) => {
    if (!account || typeof account.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(account.id) ||
        typeof account.name !== "string" || !account.name.trim() || account.name.length > 100 || ids.has(account.id)) throw new Error("Conto non valido o duplicato");
    ids.add(account.id);
    return { id: account.id, name: account.name.trim() };
  });
  const seen = new Set();
  const transactions = input.transactions.map((tx) => {
    if (!tx || typeof tx.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(tx.id) || seen.has(tx.id) ||
        !ids.has(tx.account) || !TYPES.has(tx.type) || typeof tx.date !== "string" || !validDate(tx.date) ||
        typeof tx.currency !== "string" || !/^[A-Z]{3}$/.test(tx.currency)) throw new Error("Operazione non valida");
    seen.add(tx.id);
    const trade = tx.type === "buy" || tx.type === "sell";
    const ticker = trade ? String(tx.ticker || "").trim().toUpperCase() : "";
    if (trade && !/^[A-Z0-9][A-Z0-9.^=-]{0,19}$/.test(ticker)) throw new Error("Ticker non valido");
    const toAccount = tx.type === "transfer" ? tx.toAccount : "";
    if (tx.type === "transfer" && (!ids.has(toAccount) || toAccount === tx.account)) throw new Error("Conto di destinazione non valido");
    const amount = numeric(tx.amount, false);
    const quantity = trade ? numeric(tx.quantity, false) : 0;
    const fee = trade ? numeric(tx.fee || 0) : 0;
    const tax = trade ? numeric(tx.tax || 0) : 0;
    if (tx.type === "sell" && fee + tax > amount) throw new Error("Costi superiori all'incasso della vendita");
    return { id: tx.id, account: tx.account, date: tx.date, type: tx.type, currency: tx.currency, amount, ticker, quantity, fee, tax, toAccount };
  });
  return { version: 1, accounts, transactions };
}

export function ledgerToCsv(input) {
  const data = validateLedger(input);
  const rows = [
    ...data.accounts.map(({ id, name }) => ({ record: "account", id, name })),
    ...data.transactions.map((tx) => ({ record: "transaction", ...tx })),
  ];
  return [COLUMNS.join(","), ...rows.map((row) => COLUMNS.map((column) => safeCell(row[column] ?? "")).join(","))].join("\r\n");
}

export function ledgerFromCsv(text) {
  if (typeof text !== "string" || text.length > 2000000) throw new Error("File troppo grande");
  const rows = parseCsvRows(text);
  if (!rows.length || rows[0].length !== COLUMNS.length || COLUMNS.some((name, i) => rows[0][i].replace(/^\uFEFF/, "") !== name) || rows.length > 5051) throw new Error("Intestazione o numero di righe CSV non valido");
  const data = { version: 1, accounts: [], transactions: [] };
  for (const cells of rows.slice(1)) {
    if (cells.length !== COLUMNS.length) throw new Error("Riga CSV non valida");
    const row = Object.fromEntries(COLUMNS.map((column, i) => [column, cells[i]]));
    if (row.record === "account") data.accounts.push({ id: row.id, name: row.name });
    else if (row.record === "transaction") data.transactions.push(row);
    else throw new Error("Tipo di riga CSV non valido");
  }
  return validateLedger(data);
}

export function ledgerFromJson(text) {
  if (typeof text !== "string" || text.length > 2000000) throw new Error("File troppo grande");
  return validateLedger(JSON.parse(text));
}

export function xirr(flows) {
  const merged = new Map();
  for (const flow of flows) {
    if (!validDate(flow.date) || !Number.isFinite(flow.amount)) throw new Error("Flusso non valido");
    merged.set(flow.date, (merged.get(flow.date) || 0) + flow.amount);
  }
  const ordered = [...merged].filter(([, amount]) => amount !== 0).sort(([a], [b]) => a.localeCompare(b));
  if (ordered.length < 2 || ordered[0][1] >= 0 || ordered.at(-1)[1] <= 0 ||
      ordered.some(([, amount], i) => i > 0 && amount < 0 && ordered[i - 1][1] > 0)) return null;
  const start = Date.parse(`${ordered[0][0]}T00:00:00Z`);
  const npv = (logRate) => ordered.reduce((sum, [date, amount]) => sum + amount * Math.exp(-logRate * (Date.parse(`${date}T00:00:00Z`) - start) / 31536000000), 0);
  let low = -14;
  let high = 14;
  if (!(npv(low) > 0 && npv(high) < 0)) return null;
  for (let i = 0; i < 100; i += 1) {
    const mid = (low + high) / 2;
    if (npv(mid) > 0) low = mid;
    else high = mid;
  }
  return Math.expm1((low + high) / 2);
}

function closest(history, date, maxDays, label) {
  let low = 0;
  let high = history.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (history[mid].date <= date) low = mid + 1;
    else high = mid;
  }
  const point = history[low - 1];
  if (!point || (Date.parse(date) - Date.parse(point.date)) / 86400000 > maxDays) throw new Error(`${label}: dato mancante o troppo vecchio al ${date}`);
  return point;
}

export function benchmarkReturn(history, rates, start, end) {
  if (!validDate(start) || !validDate(end) || end < start || !history?.currency) throw new Error("Intervallo o valuta del riferimento non validi");
  const prices = history.prices.filter((point) => Number.isFinite(point.adjustedPrice) && point.adjustedPrice > 0);
  const first = closest(prices, start, 7, "Riferimento");
  const last = closest(prices, end, 7, "Riferimento");
  const convert = (point) => {
    if (history.currency === "EUR") return point.adjustedPrice;
    const currency = history.currency === "GBp" ? "GBP" : history.currency;
    const rate = closest(rates, point.date, 7, `Cambio ${currency}`).rates[currency];
    if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Cambio BCE ${currency} non disponibile al ${point.date}`);
    return point.adjustedPrice * (history.currency === "GBp" ? 0.01 : 1) / rate;
  };
  return { value: convert(last) / convert(first) - 1, startDate: first.date, endDate: last.date };
}

export function evaluateLedger(input, quotes, rates, asOf) {
  const data = validateLedger(input);
  if (!validDate(asOf)) throw new Error("Data valutazione non valida");
  if (data.transactions.some((tx) => tx.date > asOf)) throw new Error("Il registro contiene operazioni future");
  if (!data.transactions.length) throw new Error("Inserisci almeno un'operazione");
  const transactions = data.transactions.map((tx, index) => ({ ...tx, index }));
  const splitEvents = new Map();
  for (const ticker of new Set(transactions.filter((tx) => tx.ticker).map((tx) => tx.ticker))) {
    const history = quotes[ticker];
    const dates = history?.splits || [];
    const events = history?.splitEvents || [];
    const firstTrade = transactions.filter((tx) => tx.ticker === ticker).map((tx) => tx.date).sort()[0];
    const relevant = dates.filter((date) => date >= firstTrade);
    for (const date of relevant) {
      const matches = events.filter((event) => event.date === date);
      if (matches.length !== 1 || !validDate(date) || !Number.isFinite(matches[0].numerator) ||
          !Number.isFinite(matches[0].denominator) || matches[0].numerator <= 0 || matches[0].denominator <= 0) {
        throw new Error(`Split rilevato per ${ticker}: rapporto non verificabile al ${date}`);
      }
    }
    splitEvents.set(ticker, relevant.map((date) => ({ ...events.find((event) => event.date === date), ticker })));
  }
  const splitChanges = [...splitEvents.values()].flat().filter((split) => split.date <= asOf)
    .map((split) => ({ ...split, type: "split", index: -1 }));
  const events = [...transactions, ...splitChanges].sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index);
  const cash = new Map();
  const positions = new Map();
  const flows = [];
  const states = [];
  const changeCash = (account, currency, amount) => {
    const key = `${account}|${currency}`;
    const next = (cash.get(key) || 0) + amount;
    if (next < -1e-7) throw new Error(`Liquidità insufficiente: ${account}, ${currency}`);
    cash.set(key, Math.max(0, next));
  };
  const fx = (amount, currency, date) => {
    if (currency === "EUR") return amount;
    const point = closest(rates, date, 7, `Cambio ${currency}`);
    const rate = point.rates[currency];
    if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Cambio BCE ${currency} non disponibile al ${date}`);
    return amount / rate;
  };
  const evaluate = (date) => {
    let value = 0;
    let cashValue = 0;
    const assets = {};
    for (const [key, balance] of cash) {
      if (balance > 1e-7) cashValue += fx(balance, key.split("|")[1], date);
    }
    value += cashValue;
    for (const position of positions.values()) {
      if (position.quantity <= 1e-7) continue;
      const history = quotes[position.ticker];
      const pence = history?.currency === "GBp" && position.currency === "GBP";
      if (!history || (!pence && history.currency !== position.currency)) throw new Error(`Valuta o quotazione non disponibile per ${position.ticker}`);
      const point = closest(history.prices, date, 7, position.ticker);
      if (!Number.isFinite(point.closePrice) || point.closePrice <= 0) throw new Error(`Prezzo di chiusura non disponibile per ${position.ticker}`);
      // Yahoo close is split-adjusted; restore the historical nominal price for historical quantities.
      const futureSplits = (splitEvents.get(position.ticker) || []).filter((split) => split.date > date)
        .reduce((factor, split) => factor * split.numerator / split.denominator, 1);
      const amount = fx(position.quantity * point.closePrice * futureSplits * (pence ? 0.01 : 1), position.currency, date);
      value += amount;
      assets[position.ticker] = (assets[position.ticker] || 0) + amount;
    }
    if (!Number.isFinite(value)) throw new Error("Valore non valido");
    return { date, value, assets, cash: cashValue };
  };
  let month = events[0].date.slice(0, 7);
  let index = 0;
  let twrFactor = 1;
  let twrAnchor = null;
  let twrStart = null;
  let twrValid = true;
  while (`${month}-01` <= asOf) {
    const [year, monthNumber] = month.split("-").map(Number);
    const last = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
    const date = last < asOf ? last : asOf;
    while (index < events.length && events[index].date <= date) {
      const eventDate = events[index].date;
      const sameDay = [];
      while (index < events.length && events[index].date === eventDate) sameDay.push(events[index++]);
      const hasExternal = sameDay.some((tx) => tx.type === "deposit" || tx.type === "withdrawal");
      const previousDate = new Date(Date.parse(`${eventDate}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
      const before = hasExternal ? evaluate(previousDate).value : null;
      if (hasExternal && twrAnchor != null) {
        if (twrAnchor > 1e-7) twrFactor *= before / twrAnchor;
        else if (before > 1e-7) twrValid = false;
      }
      let external = 0;
      for (const tx of sameDay) {
      if (tx.type === "deposit" || tx.type === "withdrawal") {
        const sign = tx.type === "deposit" ? 1 : -1;
        changeCash(tx.account, tx.currency, sign * tx.amount);
        const amount = sign * fx(tx.amount, tx.currency, tx.date);
        external += amount;
        flows.push({ date: tx.date, amount: -amount });
      } else if (tx.type === "split") {
        for (const position of positions.values()) if (position.ticker === tx.ticker) position.quantity *= tx.numerator / tx.denominator;
      } else if (tx.type === "transfer") {
        changeCash(tx.account, tx.currency, -tx.amount);
        changeCash(tx.toAccount, tx.currency, tx.amount);
      } else if (tx.type === "dividend") changeCash(tx.account, tx.currency, tx.amount);
      else if (tx.type === "fee" || tx.type === "tax") changeCash(tx.account, tx.currency, -tx.amount);
      else {
        const key = `${tx.account}|${tx.ticker}|${tx.currency}`;
        const position = positions.get(key) || { ticker: tx.ticker, currency: tx.currency, quantity: 0 };
        const sign = tx.type === "buy" ? 1 : -1;
        position.quantity += sign * tx.quantity;
        if (position.quantity < -1e-7) throw new Error(`Quantità insufficiente: ${tx.ticker}`);
        changeCash(tx.account, tx.currency, tx.type === "buy" ? -tx.amount - tx.fee - tx.tax : tx.amount - tx.fee - tx.tax);
        positions.set(key, position);
      }
      }
      if (hasExternal) {
        const after = evaluate(eventDate).value;
        const denominator = before + external;
        if (denominator > 1e-7) twrFactor *= after / denominator;
        else if (Math.abs(denominator) > 1e-7 || after > 1e-7) twrValid = false;
        twrAnchor = after;
        twrStart ||= eventDate;
      }
    }
    states.push(evaluate(date));
    if (date === asOf) break;
    month = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 7);
  }
  const latest = states.at(-1);
  if (twrAnchor > 1e-7) twrFactor *= latest.value / twrAnchor;
  else if (latest.value > 1e-7) twrValid = false;
  const irr = xirr([...flows, { date: asOf, amount: latest.value }]);
  return { states, latest, irr, twr: twrValid && twrStart && Number.isFinite(twrFactor) ? twrFactor - 1 : null, twrStart };
}
