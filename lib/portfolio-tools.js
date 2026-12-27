import { convertPrice } from "./market-history.js";

function validNonnegative(value) {
  return Number.isFinite(value) && value >= 0;
}

export function projectSavings({ initial, monthly, annualRate, years }) {
  if (!validNonnegative(initial) || !validNonnegative(monthly) ||
      !Number.isFinite(annualRate) || annualRate <= -100 ||
      !Number.isInteger(years) || years < 1 || years > 50) {
    throw new Error("Invalid projection inputs");
  }
  const rate = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  let value = initial;
  for (let month = 0; month < years * 12; month += 1) value = value * (1 + rate) + monthly;
  const contributions = initial + monthly * years * 12;
  if (!Number.isFinite(value) || !Number.isFinite(contributions)) throw new Error("Projection exceeds numeric limits");
  return { value, contributions };
}

export function rebalanceContributions(holdings, contribution) {
  if (!validNonnegative(contribution) || !holdings.length ||
      holdings.some((item) => !validNonnegative(item.value) || !validNonnegative(item.target)) ||
      Math.abs(holdings.reduce((sum, item) => sum + item.target, 0) - 100) > 0.001) {
    throw new Error("Invalid rebalancing inputs");
  }
  const total = holdings.reduce((sum, item) => sum + item.value, 0) + contribution;
  if (!Number.isFinite(total)) throw new Error("Total exceeds numeric limits");
  const deficits = holdings.map((item) => Math.max(0, total * item.target / 100 - item.value));
  const sum = deficits.reduce((a, b) => a + b, 0);
  return {
    allocations: deficits.map((amount) => sum ? contribution * amount / sum : 0),
    achievable: sum <= contribution + 0.001,
  };
}

export function compareHistories(histories, { currency = "original", rates = [] } = {}) {
  if (histories.length < 2 || histories.length > 4) throw new Error("Select two to four ETFs");
  if (!["original", "EUR"].includes(currency)) throw new Error("Invalid comparison currency");
  const maps = histories.map((history) => new Map(history.prices
    .filter((point) => point.date && Number.isFinite(point.adjustedPrice) && point.adjustedPrice > 0)
    .map((point) => [point.date, point.adjustedPrice])));
  const dates = [...maps[0].keys()].filter((date) => maps.every((map) => map.has(date))).sort();
  if (dates.length < 2) throw new Error("Insufficient common price history");
  return histories.map((history, index) => {
    const prices = dates.map((date) => currency === "EUR"
      ? convertPrice(maps[index].get(date), date, history.currency, "EUR", rates)
      : maps[index].get(date));
    let peak = prices[0];
    let maxDrawdown = 0;
    for (const price of prices) {
      peak = Math.max(peak, price);
      maxDrawdown = Math.min(maxDrawdown, (price / peak - 1) * 100);
    }
    const months = new Map();
    dates.forEach((date, i) => months.set(date.slice(0, 7), prices[i]));
    const closes = [...months.values()];
    const monthlyReturns = closes.slice(1).map((price, i) => (price / closes[i] - 1) * 100);
    return {
      ticker: history.ticker,
      currency: currency === "EUR" ? "EUR" : history.currency,
      listingCurrency: history.currency,
      archive: history.archive,
      dates,
      normalized: prices.map((price) => price / prices[0] * 100),
      maxDrawdown,
      monthlyReturns,
    };
  });
}
