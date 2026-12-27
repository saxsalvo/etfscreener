const KEYS = ["identifier", "name", "value", "assetClass", "ter", "currency"];

export function parsePositionDraft(text) {
  if (typeof text !== "string" || text.length > 100000) throw new Error("Bozza non valida o troppo grande");
  const parsed = JSON.parse(text);
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.holdings) || !parsed.holdings.length || parsed.holdings.length > 30) {
    throw new Error("Bozza non valida");
  }
  return parsed.holdings.map((item) => {
    if (!item || KEYS.some((key) => typeof item[key] !== "string" || item[key].length > 200)) throw new Error("Posizione non valida nella bozza");
    if (!["", "equity", "bonds", "cash", "other", "unknown"].includes(item.assetClass)) throw new Error("Esposizione non valida nella bozza");
    return Object.fromEntries(KEYS.map((key) => [key, item[key]]));
  });
}
