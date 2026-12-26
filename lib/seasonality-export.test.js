import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { buildResearchWorkbook, createResearchSheetWriter } from "./seasonality-export.js";

function readWorkbook(buffer) {
  const files = unzipSync(new Uint8Array(buffer));
  const text = (path) => strFromU8(files[path]);
  const strings = [...text("xl/sharedStrings.xml").matchAll(/<si><t(?: [^>]*)?>(.*?)<\/t><\/si>/g)].map((match) =>
    match[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&"));
  const names = [...text("xl/workbook.xml").matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((match) => match[1]);
  return names.map((name, index) => {
    const xml = text(`xl/worksheets/sheet${index + 1}.xml`);
    const rows = [...xml.matchAll(/<row r="\d+"[^>]*>(.*?)<\/row>/g)].map((match) =>
      Object.fromEntries([...match[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)><v>(.*?)<\/v><\/c>/g)].map((cell) => [
        cell[1], cell[2].includes('t="s"') ? strings[Number(cell[3])] : cell[2].includes('t="b"') ? cell[3] === "1" : Number(cell[3]),
      ])));
    const headers = rows[0];
    return { name, xml, rows: rows.map((row) => Object.fromEntries(Object.entries(headers).map(([column, header]) => [header, row[column] ?? null]))) };
  });
}

test("Excel includes every loaded window, reference, status, observation and chart point", async () => {
  const tickers = ["XMHQ", "IVV", ...Array.from({ length: 102 }, (_, index) => `T${index + 1}`), "BIL"];
  const observation = { year: 2010, entryDate: "2010-01-02", exitDate: "2010-01-05", returnPct: 1.25, regime: null, priorReturn: -2, trend: "down", path: [{ day: 0, returnPct: 0 }, { day: 3, returnPct: 1.25 }] };
  const rows = tickers.map((ticker) => ({
    ticker, reference: ticker === "BIL", name: "=1+2", startDate: "2027-01-02", endDate: "2027-01-05",
    zoneStart: "2027-01-01", zoneEnd: "2027-01-06", zoneWindows: 2, zoneAdmitted: 1,
    score: 75, ranking: 70, rating: "yellow", durationDays: 3, periods: { 10: { samples: 8, bull: { samples: 3 }, bear: { samples: 5 }, sufficient: true } },
    observations: [observation], holdout: { available: true, samples: 5, median: 1.5, observations: [{ ...observation, path: undefined, year: 2020 }] },
    selection: { samples: 8, successRate: 75, median: 1 }, comparison: { firstYear: 2016, lastYear: 2020, samples: 5, successRate: 60, median: 1, worst: -2, observations: [{ ...observation, path: undefined, year: 2017 }] },
    comparisonBaseline: { years: 5, sampleSuccessRate: 60, successRate: 50 }, admission: { eligible: true, advantage: 10, reasons: [] },
    finalCheck: { firstYear: 2021, lastYear: 2025, samples: 5, observations: [{ ...observation, path: undefined, year: 2021 }] },
    allHistory: { samples: 10, observations: [{ ...observation, path: undefined, year: 2022 }] },
    baseline: { years: 5, sampleSuccessRate: 75, successRate: 60 }, stability: { stable: 10, valid: 20 }, currentContext: { regime: "bull", similar: { samples: 3 } },
  }));
  const progress = { tickers: [...tickers, "EMPTY", "FAIL", "PENDING"], scope: "custom", total: 108, mode: "search", start: "2027-01-02", end: "2027-01-05", regime: "all", trend: "all", coverage: "80", minSuccess: "60", minAverage: "", splitYear: "2015", startedAt: "2026-01-01T00:00:00Z", finishedAt: "2026-01-01T00:01:00Z", cancelled: true };
  const reports = [...tickers.map((ticker) => ({ ticker, name: "Fund", resultCount: 1, missingAdjusted: ticker === "XMHQ" ? 1 : 0, missingAdjustedDates: ticker === "XMHQ" ? ["2018-01-03"] : [] })), { ticker: "EMPTY", resultCount: 0, benchmarkError: "SPY unavailable" }];
  const buffer = await buildResearchWorkbook({ progress, reports, failures: [{ ticker: "FAIL", message: "Failed" }], rows, lang: "it", categories: { BIL: "Liquidità" } });
  const sheets = readWorkbook(buffer);
  const sheet = (name) => sheets.find((item) => item.name === name);
  const record = (name, row) => sheet(name).rows[row - 1];

  assert.deepEqual(sheets.map((item) => item.name), ["Sintesi", "Analisi", "Strumenti", "Qualità dati", "Finestre", "Orizzonti", "Osservazioni", "Curve", "Legenda"]);
  assert.equal(sheet("Sintesi").rows.length, 106);
  assert.equal(record("Sintesi", 106).Ticker, "BIL");
  assert.equal(record("Sintesi", 2)["Confronto · Successo"], 0.6);
  assert.equal(record("Sintesi", 2)["Ammissione · Vantaggio in punti percentuali"], 10);
  assert.equal(record("Sintesi", 2)["Inizio zona"], (Date.UTC(2027, 0, 1) - Date.UTC(1899, 11, 30)) / 86400000);
  assert.match(record("Sintesi", 2)["Avviso storico"], /2019/);
  assert.ok(record("Sintesi", 2)["Data cambio indice"] > 43000);
  assert.equal(record("Sintesi", 3)["Alternativa UCITS indicativa"], "CSSPX.MI");
  assert.match(record("Sintesi", 3)["Fonte alternativa UCITS"], /ishares\.com/);
  assert.equal(record("Sintesi", 2)["Alternativa UCITS indicativa"], null);
  assert.match(sheet("Sintesi").xml, /<autoFilter /);
  assert.match(sheet("Sintesi").xml, /state="frozen"/);
  assert.ok(sheet("Legenda").rows.some((row) => row.Colonna === "Confronto · Successo"));
  assert.equal(sheet("Strumenti").rows.length, 109);
  assert.equal(record("Strumenti", 106).Ticker, "BIL");
  assert.equal(record("Strumenti", 106)["Riferimento liquidità"], true);
  assert.equal(record("Strumenti", 106)["Categorie indicative"], "Liquidità");
  assert.equal(record("Strumenti", 107).Stato, "nessun risultato");
  assert.equal(record("Strumenti", 107)["Errore SPY"], "SPY unavailable");
  assert.equal(record("Strumenti", 108).Errore, "Failed");
  assert.equal(record("Strumenti", 109).Stato, "non completato");
  assert.ok(sheet("Qualità dati").rows.some((row) => row.Ticker === "XMHQ" && row["Serie interessata"] === "XMHQ" && row.Data > 43000));
  assert.equal(sheet("Finestre").rows.length, 106);
  assert.equal(record("Finestre", 106).Ticker, "BIL");
  assert.equal(record("Finestre", 2)["Nome strumento"], "=1+2");
  assert.doesNotMatch(sheet("Finestre").xml, /<f[ >]/);
  assert.equal(record("Finestre", 2)["Successo minimo iniziale"], 0.75);
  assert.equal(record("Finestre", 2)["Periodi ordinari iniziali · Successo"], 0.6);
  assert.equal(record("Finestre", 2)["Storico successivo complessivo · Mediana"], 0.015);
  assert.equal(record("Orizzonti", 2)["Regime bear · Numero casi"], 5);
  assert.equal(sheet("Osservazioni").rows.length, 421);
  assert.equal(record("Osservazioni", 2).Campione, "scelta");
  assert.equal(record("Osservazioni", 2)["Regime SPY"], null);
  assert.equal(record("Osservazioni", 3).Campione, "confronto");
  assert.equal(record("Osservazioni", 3)["Anno iniziale"], 2017);
  assert.equal(sheet("Curve").rows.length, 211);
  assert.equal(record("Curve", 3).Rendimento, 0.0125);
});

test("Excel remains usable when every instrument fails or is not completed", async () => {
  const progress = { tickers: ["FAIL", "PENDING"], scope: "custom", total: 2, mode: "exact", start: "2027-01-02", end: "2027-01-05", regime: "all", trend: "all", coverage: "80", minSuccess: "60", minAverage: "", splitYear: "2015", startedAt: "2026-01-01T00:00:00Z", finishedAt: "2026-01-01T00:01:00Z", cancelled: true };
  const buffer = await buildResearchWorkbook({ progress, reports: [], failures: [{ ticker: "FAIL", message: "Failed" }], rows: [], lang: "en", categories: {} });
  const sheets = readWorkbook(buffer);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Summary", "Analysis", "Instruments", "Data quality", "Windows", "Horizons", "Observations", "Paths", "Glossary"]);
  assert.equal(sheets[2].rows[1].Status, "error");
  assert.equal(sheets[2].rows[2].Status, "not completed");
  assert.equal(sheets[4].rows.length, 1);
});

test("sheets split at the row limit without losing data", () => {
  const sheets = [];
  const writer = createResearchSheetWriter(sheets, "Curve", ["value"], 3);
  for (let value = 0; value < 5; value += 1) writer.add({ value });
  assert.deepEqual(sheets.map((sheet) => sheet.sheet), ["Curve", "Curve 2", "Curve 3"]);
  assert.deepEqual(sheets.flatMap((sheet) => sheet.data.slice(1).map((row) => row[0])), [0, 1, 2, 3, 4]);
  assert.throws(() => writer.add({ value: "x".repeat(32768) }), /Cell text too long/);
});
