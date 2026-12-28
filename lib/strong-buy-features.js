import { convertPrice } from "./market-history.js";

export const TICKERS = ("SPY QQQ IWM DIA VUG VTV VIG EFA EEM VGK EWJ XLK XLF XLV XLE XLI XLP XLU XLY XLB SMH VNQ " +
  "RSP MDY IJS IWF IWD VYM DVY SDY VWO VEU EWZ FXI EWT EWA EWC XBI IBB GDX IYR IYT ITA XHB XRT").split(" ");
export const TOP = 5;
export const MIN_ETF = 12;
export const ROUND_TRIP_COST = 0.001;
export const EXPLORATORY_WEIGHTS = { lowVol: 0.75, momentum12: 0.25 };
const DAY = 86400000;
const mean = (a) => a.length ? a.reduce((sum, value) => sum + value, 0) / a.length : null;
const toDate = (time) => new Date(time).toISOString().slice(0, 10);
const day = (value) => Date.parse(`${value}T00:00:00Z`);
const ratio = (a, b) => a / b - 1;
const median = (a) => {
  if (!a.length) return null;
  const values = [...a].sort((x, y) => x - y), mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
};

export function shiftMonth(month, offset) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + offset, 1)).toISOString().slice(0, 7);
}

const monthEnd = (month) => day(`${shiftMonth(month, 1)}-01`) - DAY;

export function prepareSeries(ticker, currency, quotes, rates, asOf) {
  const points = [];
  let missingAdjusted = 0;
  for (const quote of quotes) {
    const date = typeof quote.date === "string" ? quote.date.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day(date)) || toDate(day(date)) !== date) {
      throw new Error(`${ticker}: data quotazione non valida`);
    }
    if (date < "2000-01-01" || date >= asOf) continue;
    const adjusted = quote.adjclose;
    if (!Number.isFinite(adjusted) || adjusted <= 0) {
      missingAdjusted += 1;
      points.push({ date, value: null });
    } else {
      const value = convertPrice(adjusted, date, currency, "EUR", rates);
      if (!Number.isFinite(value) || value <= 0) throw new Error(`${ticker}: conversione EUR non valida il ${date}`);
      points.push({ date, value });
    }
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  if (points.some((point, index) => index > 0 && point.date === points[index - 1].date)) throw new Error(`${ticker}: date duplicate`);
  const months = new Map();
  for (const point of points) {
    const month = point.date.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(point);
  }
  return { ticker, currency, points, months, missingAdjusted };
}

export function monthWindow(series, month) {
  const points = series.months.get(month);
  if (!points?.length) return null;
  const first = points[0], last = points.at(-1);
  if (day(first.date) - day(`${month}-01`) > 7 * DAY || monthEnd(month) - day(last.date) > 7 * DAY ||
      first.date === last.date || points.some((point, i) => !Number.isFinite(point.value) || point.value <= 0 ||
        (i > 0 && day(point.date) - day(points[i - 1].date) > 7 * DAY))) return null;
  return { first, last };
}

export function rankingFeaturesFor(series, targetMonth, referenceDate) {
  const recent = series.points.filter((point) => point.date < `${targetMonth}-01`).slice(-61);
  if (recent.length < 61 || recent.some((point, i) => !Number.isFinite(point.value) || point.value <= 0 ||
      (i > 0 && day(point.date) - day(recent[i - 1].date) > 7 * DAY))) return null;
  if (day(referenceDate) - day(recent.at(-1).date) > 7 * DAY) return null;
  const p2 = monthWindow(series, shiftMonth(targetMonth, -2))?.last.value;
  const p13 = monthWindow(series, shiftMonth(targetMonth, -13))?.last.value;
  if (![p2, p13].every((value) => Number.isFinite(value) && value > 0)) return null;
  const returns = recent.slice(1).map((point, i) => Math.log(point.value / recent[i].value));
  const average = mean(returns);
  return {
    ticker: series.ticker, momentum12: ratio(p2, p13),
    lowVol: -Math.sqrt(mean(returns.map((value) => (value - average) ** 2))),
  };
}

export function featuresFor(series, targetMonth) {
  const ranking = rankingFeaturesFor(series, targetMonth, `${targetMonth}-01`);
  if (!ranking) return null;
  const close = (month) => monthWindow(series, month)?.last.value;
  const recent = series.points.filter((point) => point.date < `${targetMonth}-01`).slice(-201);
  if (recent.length < 201 || recent.some((point, i) => !Number.isFinite(point.value) || point.value <= 0 ||
      (i > 0 && day(point.date) - day(recent[i - 1].date) > 7 * DAY))) return null;
  if (day(`${targetMonth}-01`) - day(recent.at(-1).date) > 7 * DAY) return null;
  const p1 = close(shiftMonth(targetMonth, -1));
  const p4 = close(shiftMonth(targetMonth, -4));
  const p7 = close(shiftMonth(targetMonth, -7));
  if (![p1, p4, p7].every((value) => Number.isFinite(value) && value > 0)) return null;
  const seasonal = [];
  for (let years = 1; years <= 20; years++) {
    const prior = monthWindow(series, shiftMonth(targetMonth, -12 * years));
    if (prior) seasonal.push((1 + ratio(prior.last.value, prior.first.value)) * (1 - ROUND_TRIP_COST) - 1);
  }
  if (seasonal.length < 5) return null;
  return {
    ...ranking, momentum3: ratio(p1, p4), momentum6: ratio(p1, p7),
    trend: ratio(p1, mean(recent.slice(-200).map((point) => point.value))),
    seasonalWin: (seasonal.filter((value) => value > 0).length + 5) / (seasonal.length + 10),
    seasonalMedian: median(seasonal), seasonalSamples: seasonal.length,
  };
}

export function percentileRanks(candidates, key) {
  const result = new Map();
  const sorted = [...candidates].sort((a, b) => a[key] - b[key]);
  for (let first = 0; first < sorted.length;) {
    let end = first + 1;
    while (end < sorted.length && sorted[end][key] === sorted[first][key]) end++;
    const rank = (first + (end - first) / 2) / candidates.length;
    for (let index = first; index < end; index++) result.set(sorted[index].ticker, rank);
    first = end;
  }
  return result;
}

export function rankCandidates(candidates, hypothesis) {
  const keys = Object.keys(hypothesis.weights);
  const ranks = Object.fromEntries(keys.map((key) => [key, percentileRanks(candidates, key)]));
  return candidates.map((item) => ({
    ticker: item.ticker,
    score: keys.reduce((total, key) => total + hypothesis.weights[key] * ranks[key].get(item.ticker), 0),
  })).sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker));
}
