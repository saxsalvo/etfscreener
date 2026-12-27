export function parseEcbRates(xml) {
  if (typeof xml !== "string" || !xml.includes("http://www.ecb.int/vocabulary/2002-08-01/eurofxref")) throw new Error("Formato BCE non valido");
  const rows = [];
  for (const match of xml.matchAll(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]\s*>([\s\S]*?)<\/Cube>/g)) {
    const rates = {};
    for (const rate of match[2].matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]\s*\/>/g)) {
      const value = Number(rate[2]);
      if (!Number.isFinite(value) || value <= 0 || rates[rate[1]]) throw new Error("Cambio BCE non valido");
      rates[rate[1]] = value;
    }
    if (!Object.keys(rates).length) throw new Error("Cambi BCE mancanti");
    rows.push({ date: match[1], rates });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length || rows.some((row, i) => i > 0 && rows[i - 1].date === row.date)) throw new Error("Storico BCE non valido");
  return rows;
}
