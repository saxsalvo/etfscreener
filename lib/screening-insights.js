export function screeningInsights(row, lang = "it") {
  const it = lang === "it";
  const items = [];
  if (Number.isFinite(row.rsi14) && row.rsi14 < 30) {
    items.push({ label: it ? "RSI basso" : "Low RSI", reason: it ? `RSI ${row.rsi14.toFixed(1)} < 30; non implica un rimbalzo.` : `RSI ${row.rsi14.toFixed(1)} < 30; a rebound is not guaranteed.` });
  }
  if (Number.isFinite(row.relativeVolume) && row.relativeVolume >= 1.5) {
    items.push({ label: it ? "Volume elevato" : "High volume", reason: it ? `Volume relativo ${row.relativeVolume.toFixed(1)}x >= 1,5x; non indica la direzione dei flussi.` : `Relative volume ${row.relativeVolume.toFixed(1)}x >= 1.5x; this does not show flow direction.` });
  }
  if (Number.isFinite(row.distance52wHigh) && row.distance52wHigh <= 0 && row.distance52wHigh >= -5) {
    items.push({ label: it ? "Vicino ai massimi" : "Near highs", reason: it ? `${row.distance52wHigh.toFixed(1)}% dal massimo a 52 settimane.` : `${row.distance52wHigh.toFixed(1)}% from the 52-week high.` });
  }
  return items;
}

export function isKnownLeveraged(row) {
  return (row.categories || []).some((category) => category === "leveragedInverse" || category === "extendedLeveragedInverse");
}
