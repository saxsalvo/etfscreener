const DAY = 86400000;

function shiftMonths(date, months) {
  const [year, month, day] = date.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return first.toISOString().slice(0, 10);
}

function rateAt(rates, date, currency) {
  if (currency === "EUR") return 1;
  let low = 0;
  let high = rates.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (rates[mid].date <= date) low = mid + 1;
    else high = mid;
  }
  const entry = rates[low - 1];
  if (!entry || (Date.parse(date) - Date.parse(entry.date)) / DAY > 7 || !(entry.rates[currency] > 0)) throw new Error(`Cambio BCE ${currency} non disponibile per ${date}`);
  return entry.rates[currency];
}

export function convertPrice(price, date, sourceCurrency, targetCurrency, rates) {
  const source = sourceCurrency === "GBp" ? "GBP" : sourceCurrency;
  if (!/^[A-Z]{3}$/.test(source || "")) throw new Error("Valuta di quotazione non disponibile");
  return price * (sourceCurrency === "GBp" ? 0.01 : 1) / rateAt(rates, date, source) * rateAt(rates, date, targetCurrency);
}

export function marketComparison(histories, rates, currency) {
  if (!["EUR", "USD"].includes(currency) || histories.length < 2) throw new Error("Dati di confronto insufficienti");
  const rawMaps = histories.map((history) => {
    return new Map(history.prices.filter((point) => Number.isFinite(point.adjustedPrice) && point.adjustedPrice > 0).map((point) => [
      point.date, point.adjustedPrice,
    ]));
  });
  const dates = [...rawMaps[0].keys()].filter((date) => rawMaps.every((map) => map.has(date))).sort();
  if (dates.length < 2) throw new Error("Sedute comuni insufficienti o prezzi rettificati mancanti");
  const end = dates.at(-1);
  function dateAt(target) {
    const date = dates.findLast((item) => item <= target);
    return date && (Date.parse(target) - Date.parse(date)) / DAY <= 7 ? date : null;
  }
  const starts = {
    weekReturn: dates.length > 5 ? dates.at(-6) : null,
    monthReturn: dateAt(shiftMonths(end, -1)),
    quarterReturn: dateAt(shiftMonths(end, -3)),
    ytdReturn: dateAt(`${Number(end.slice(0, 4)) - 1}-12-31`),
    yearReturn: dateAt(shiftMonths(end, -12)),
  };
  const year = starts.yearReturn ? dates.filter((date) => date >= starts.yearReturn) : [];
  const last200Dates = dates.length >= 200 ? dates.slice(-200) : [];
  const neededDates = new Set([end, ...Object.values(starts).filter(Boolean), ...year, ...last200Dates]);
  const maps = histories.map((history, i) => new Map([...neededDates].map((date) => [
    date, convertPrice(rawMaps[i].get(date), date, history.currency, currency, rates),
  ])));
  const rows = histories.map((history, i) => {
    const prices = maps[i];
    const current = prices.get(end);
    const returns = Object.fromEntries(Object.entries(starts).map(([key, start]) => [key, start ? (current / prices.get(start) - 1) * 100 : null]));
    const values = year.map((date) => prices.get(date));
    const daily = values.slice(1).map((value, index) => value / values[index] - 1);
    const mean = daily.reduce((sum, value) => sum + value, 0) / daily.length;
    const volatility = daily.length >= 2 ? Math.sqrt(daily.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (daily.length - 1)) * Math.sqrt(252) * 100 : null;
    const last200 = last200Dates.map((date) => prices.get(date));
    const ma200 = last200.length === 200 ? last200.reduce((sum, value) => sum + value, 0) / 200 : null;
    return { ticker: history.ticker, currency, lastDate: end, ...returns, volatility,
      fromHigh: values.length ? (current / Math.max(...values) - 1) * 100 : null,
      fromMa200: ma200 ? (current / ma200 - 1) * 100 : null,
      series: year.map((date) => ({ date, value: prices.get(date) / values[0] * 100 })) };
  });
  return { date: end, starts, rows };
}
