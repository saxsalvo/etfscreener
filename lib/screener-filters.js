export const NUMERIC_COLUMN_KEYS = new Set([
  "ter", "score", "price", "dailyReturn", "threeDayReturn", "weekReturn", "monthReturn",
  "year1Return", "year3Return", "year5Return", "year10Return", "rsi14", "positive10",
  "positive20", "streak", "distanceSma20", "distanceSma200", "rvol", "volatility20d",
  "drawdownFromAth", "range52wPosition", "distance52wHigh", "maxDrawdown52w", "netAssets",
]);

export const CATEGORICAL_COLUMN_KEYS = ["ticker", "name", "category", "currency", "trend", "smaCross", "borsa"];

export function getColumnNumericValue(key, row) {
  if (key === "rvol") return row.relativeVolume;
  if (key === "smaCross") return row.smaCross?.distancePercent;
  return row[key];
}

export function getColumnFilterValues(key, row) {
  if (key === "ticker") return [row.ticker];
  if (key === "name") return [row.name || row.ticker];
  if (key === "category") return row.categories?.length ? row.categories : ["-"];
  if (key === "currency") return [row.currency || "-"];
  if (key === "trend") return [row.trend || "unavailable"];
  if (key === "smaCross") return [row.smaCross?.regime || "unavailable"];
  if (key === "borsa") return [row.exchange || "-"];
  return [];
}

export function columnPassesFilter(key, filterValue, row) {
  if (!filterValue) return true;
  if (NUMERIC_COLUMN_KEYS.has(key)) {
    const { min, max } = filterValue;
    const value = getColumnNumericValue(key, row);
    if (min !== "" && min != null && (value == null || !Number.isFinite(Number(value)) || Number(value) < Number(min))) return false;
    if (max !== "" && max != null && (value == null || !Number.isFinite(Number(value)) || Number(value) > Number(max))) return false;
    return true;
  }
  if (!filterValue.length) return true;
  return getColumnFilterValues(key, row).some((value) => filterValue.includes(value));
}

export function columnFilterOptions(rows, filters, key) {
  const otherFilters = Object.entries(filters).filter(([filterKey]) => filterKey !== key);
  const matching = rows.filter((row) => otherFilters.every(([filterKey, value]) => columnPassesFilter(filterKey, value, row)));
  const selected = Array.isArray(filters[key]) ? filters[key] : [];
  return [...new Set([...matching.flatMap((row) => getColumnFilterValues(key, row)), ...selected])];
}
