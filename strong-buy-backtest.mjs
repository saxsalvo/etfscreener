// Ricerca esplorativa, non un consiglio d'investimento.
// Node >= 22.13; archivio locale prezzi e API locale /api/portfolio-rates.
// Esempi: node strong-buy-backtest.mjs --demo
//          node strong-buy-backtest.mjs --output=C:\percorso\nuovo-risultato.json
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { featuresFor, MIN_ETF, monthWindow, prepareSeries, rankCandidates, ROUND_TRIP_COST, shiftMonth, TICKERS, TOP } from "./lib/strong-buy-features.js";

export { featuresFor, MIN_ETF, prepareSeries, rankCandidates, ROUND_TRIP_COST, shiftMonth, TICKERS, TOP };
const DAY = 86400000;
const START_YEAR = 2009;
const TRAIN_END = 2016;
const VALIDATION_END = 2022;
const LAST_TRAINING_PICK = 3;
const mean = (a) => a.length ? a.reduce((sum, value) => sum + value, 0) / a.length : null;
const toDate = (time) => new Date(time).toISOString().slice(0, 10);
const day = (value) => Date.parse(`${value}T00:00:00Z`);
const ratio = (a, b) => a / b - 1;
const median = (a) => {
  if (!a.length) return null;
  const values = [...a].sort((x, y) => x - y), mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
};

export const HYPOTHESES = [
  { id: "momentum-12-1", weights: { momentum12: 1 } },
  { id: "momentum-3", weights: { momentum3: 1 } },
  { id: "momentum-6", weights: { momentum6: 1 } },
  { id: "bassa-volatilita", weights: { lowVol: 1 } },
  { id: "trend-200", weights: { trend: 1 } },
  { id: "stagionalita-successi", weights: { seasonalWin: 1 } },
  { id: "stagionalita-mediana", weights: { seasonalMedian: 1 } },
  { id: "stagionalita-momentum", weights: { seasonalWin: 0.5, momentum12: 0.5 } },
  { id: "stagionalita-rischio", weights: { seasonalWin: 0.5, lowVol: 0.5 } },
  { id: "momentum-trend-bassavol", weights: { momentum12: 25 / 55, trend: 15 / 55, lowVol: 15 / 55 } },
  { id: "equilibrato", weights: { seasonalWin: 0.25, momentum12: 0.25, trend: 0.25, lowVol: 0.25 } },
];

export function buildScenario(series, month) {
  const candidates = series.map((item) => featuresFor(item, month)).filter(Boolean);
  if (candidates.length < MIN_ETF) return { month, reason: "insufficient_point_in_time_history", eligible: candidates.length };
  const rankings = Object.fromEntries(HYPOTHESES.map((hypothesis) => [hypothesis.id, rankCandidates(candidates, hypothesis).slice(0, TOP)]));
  const outcomes = {};
  const unavailable = [];
  for (const candidate of candidates) {
    const item = series.find((value) => value.ticker === candidate.ticker);
    const window = monthWindow(item, month);
    if (!window) unavailable.push(candidate.ticker);
    else outcomes[candidate.ticker] = {
      entryDate: window.first.date, exitDate: window.last.date,
      netEur: (1 + ratio(window.last.value, window.first.value)) * (1 - ROUND_TRIP_COST) - 1,
    };
  }
  if (unavailable.length) return { month, reason: "missing_future_outcomes", eligible: candidates.length, unavailable, rankings };
  return { month, eligible: candidates.length, candidates, rankings, outcomes };
}

export function evaluateScenario(scenario, id) {
  if (scenario.reason) throw new Error("Scenario non valutabile");
  const selected = scenario.rankings[id];
  if (!selected || selected.length !== TOP) throw new Error("Classifica non valida");
  const returns = selected.map(({ ticker }) => scenario.outcomes[ticker].netEur);
  const all = Object.values(scenario.outcomes).map((outcome) => outcome.netEur);
  const selectedTickers = new Set(selected.map((item) => item.ticker));
  const other = Object.entries(scenario.outcomes).filter(([ticker]) => !selectedTickers.has(ticker)).map(([, outcome]) => outcome.netEur);
  return {
    month: scenario.month, tickers: selected.map((item) => item.ticker), individualReturns: returns,
    success: mean(returns.map((value) => Number(value > 0))), portfolioReturn: mean(returns),
    allSuccess: mean(all.map((value) => Number(value > 0))), allReturn: mean(all),
    otherSuccess: mean(other.map((value) => Number(value > 0))), otherReturn: mean(other),
  };
}

export function chooseHypotheses(scenarios) {
  const usable = scenarios.filter((scenario) => !scenario.reason);
  function results(first, last, ids) {
    const period = usable.filter((scenario) => Number(scenario.month.slice(0, 4)) >= first && Number(scenario.month.slice(0, 4)) <= last);
    return ids.map((id) => {
      const rows = period.map((scenario) => evaluateScenario(scenario, id));
      return { id, months: rows.length, success: mean(rows.map((row) => row.success)), meanReturn: mean(rows.map((row) => row.portfolioReturn)) };
    }).sort((a, b) => (b.success ?? -Infinity) - (a.success ?? -Infinity) || a.id.localeCompare(b.id));
  }
  const training = results(START_YEAR, TRAIN_END, HYPOTHESES.map((hypothesis) => hypothesis.id));
  if (!training.length || training[0].months < 36) throw new Error("Meno di 36 mesi valutabili nel periodo di scelta");
  const finalists = training.slice(0, LAST_TRAINING_PICK).map((result) => result.id);
  const validation = results(TRAIN_END + 1, VALIDATION_END, finalists);
  if (!validation.length || validation[0].months < 24) throw new Error("Meno di 24 mesi valutabili nel periodo di convalida");
  return { training, validation, selected: validation[0].id };
}

export function provisionalRanking(series, asOf, hypothesisId, demo = false) {
  const hypothesis = HYPOTHESES.find((item) => item.id === hypothesisId);
  if (!hypothesis || !Number.isFinite(day(asOf))) throw new Error("Parametri classifica provvisoria non validi");
  const targetMonth = shiftMonth(asOf.slice(0, 7), 1);
  const eligible = [];
  for (const item of series) {
    const latest = item.points.at(-1)?.date;
    if (latest && latest >= asOf) throw new Error(`${item.ticker}: prezzi futuri nella classifica provvisoria`);
    const fetched = item.archive?.fetchedAt?.slice(0, 10);
    if (!latest || day(asOf) - day(latest) > 7 * DAY ||
        (!demo && (!fetched || !Number.isFinite(day(fetched)) || fetched > asOf || day(asOf) - day(fetched) > 7 * DAY))) continue;
    const features = featuresFor(item, targetMonth);
    if (features) eligible.push(features);
  }
  if (eligible.length < MIN_ETF) return { targetMonth, asOf, eligible: eligible.length, ranking: [] };
  const ranking = rankCandidates(eligible, hypothesis).slice(0, TOP).map((item) => ({
    ...item, lastPriceDate: series.find((value) => value.ticker === item.ticker).points.at(-1).date,
  }));
  return { targetMonth, asOf, eligible: eligible.length, ranking };
}

function randomGenerator(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

function bootstrapYears(rows, key, iterations = 10000) {
  const grouped = new Map();
  for (const row of rows) {
    const year = row.month.slice(0, 4);
    if (!grouped.has(year)) grouped.set(year, []);
    grouped.get(year).push(row[key]);
  }
  const years = [...grouped.values()];
  if (years.length < 2) return null;
  const random = randomGenerator(481516), samples = [];
  for (let i = 0; i < iterations; i++) {
    const draws = [];
    for (let j = 0; j < years.length; j++) draws.push(...years[Math.floor(random() * years.length)]);
    samples.push(mean(draws));
  }
  samples.sort((a, b) => a - b);
  return [samples[Math.floor(iterations * 0.025)], samples[Math.floor(iterations * 0.975)]];
}

export function describe(rows) {
  const all = rows.flatMap((row) => row.individualReturns);
  const negative = all.filter((value) => value < 0);
  let value = 1, peak = 1, drawdown = 0;
  for (const row of rows) {
    value *= 1 + row.portfolioReturn;
    peak = Math.max(peak, value);
    drawdown = Math.min(drawdown, value / peak - 1);
  }
  return {
    months: rows.length, decisions: all.length, positives: all.filter((x) => x > 0).length,
    success: mean(rows.map((row) => row.success)), portfolioPositive: mean(rows.map((row) => Number(row.portfolioReturn > 0))),
    meanReturn: mean(rows.map((row) => row.portfolioReturn)), medianIndividual: median(all),
    meanLoss: mean(negative), maxDrawdown: rows.length ? drawdown : null,
    meanSuccessAdvantage: mean(rows.map((row) => row.success - row.allSuccess)),
    successAdvantageCI: bootstrapYears(rows.map((row) => ({ ...row, difference: row.success - row.allSuccess })), "difference"),
    meanSuccessAdvantageOverOthers: mean(rows.map((row) => row.success - row.otherSuccess)),
    successAdvantageOverOthersCI: bootstrapYears(rows.map((row) => ({ ...row, difference: row.success - row.otherSuccess })), "difference"),
    meanReturnAdvantage: mean(rows.map((row) => row.portfolioReturn - row.allReturn)),
  };
}

function demoQuotes(ticker, index, asOf) {
  const random = randomGenerator(103 + index), quotes = [];
  let price = 100;
  for (let time = Date.UTC(2000, 0, 1); time < day(asOf); time += DAY) {
    const d = new Date(time);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    price *= Math.exp(0.0002 + (random() - 0.5) * 0.025);
    quotes.push({ date: toDate(time), adjclose: price });
  }
  return { ticker, currency: "EUR", quotes, archive: null };
}

export async function loadPrices(asOf, demo) {
  if (demo) return { items: TICKERS.map((ticker, index) => demoQuotes(ticker, index, asOf)), failures: [], rates: [] };
  const response = await fetch("http://localhost:3000/api/portfolio-rates");
  if (!response.ok) throw new Error(`Tassi BCE non disponibili: HTTP ${response.status}`);
  const rates = (await response.json()).rates;
  if (!Array.isArray(rates) || !rates.length) throw new Error("Tassi BCE non disponibili");
  const db = new DatabaseSync(resolve(".data", "prices.sqlite"), { readOnly: true });
  const query = db.prepare("SELECT id, requested_from, fetched_at, payload FROM price_snapshots WHERE ticker = ? ORDER BY requested_from ASC, fetched_at DESC, id DESC LIMIT 1");
  const items = [], failures = [];
  try {
    for (const ticker of TICKERS) {
      try {
        const row = query.get(ticker);
        if (!row) throw new Error("snapshot non disponibile");
        const chart = JSON.parse(gunzipSync(row.payload).toString("utf8"));
        if (!Array.isArray(chart.quotes)) throw new Error("quotazioni mancanti");
        items.push({ ticker, currency: chart.meta?.currency, quotes: chart.quotes,
          archive: { id: row.id, requestedFrom: row.requested_from, fetchedAt: row.fetched_at } });
      } catch (error) {
        failures.push({ ticker, message: error.message || String(error) });
      }
    }
  } finally { db.close(); }
  return { items, failures, rates };
}

function percent(value) {
  return value == null ? "n.d." : `${(value * 100).toFixed(2)}%`;
}
function points(value) {
  return value == null ? "n.d." : `${(value * 100).toFixed(2)} pp`;
}

export async function main(args = process.argv.slice(2)) {
  const demo = args.includes("--demo");
  const outputArgs = args.filter((arg) => arg.startsWith("--output="));
  if (outputArgs.length > 1 || args.some((arg) => arg !== "--demo" && !arg.startsWith("--output="))) {
    throw new Error("Uso: node strong-buy-backtest.mjs [--demo] [--output=nuovo-file.json]");
  }
  const output = outputArgs[0]?.slice("--output=".length);
  if (outputArgs.length && !output) throw new Error("Specificare un percorso di output");
  const asOf = new Date().toISOString().slice(0, 10);
  const loaded = await loadPrices(asOf, demo);
  const series = [], failures = [...loaded.failures];
  for (const item of loaded.items) {
    try {
      const prepared = prepareSeries(item.ticker, item.currency, item.quotes, loaded.rates, asOf);
      prepared.archive = item.archive;
      series.push(prepared);
    } catch (error) {
      failures.push({ ticker: item.ticker, message: error.message || String(error) });
    }
  }
  const scenarios = [];
  for (let month = `${START_YEAR}-01`; month < asOf.slice(0, 7); month = shiftMonth(month, 1)) {
    scenarios.push(buildScenario(series, month));
  }
  const selection = chooseHypotheses(scenarios);
  const holdout = scenarios.filter((scenario) => !scenario.reason && Number(scenario.month.slice(0, 4)) > VALIDATION_END);
  const rows = holdout.map((scenario) => evaluateScenario(scenario, selection.selected));
  const momentum = holdout.map((scenario) => evaluateScenario(scenario, "momentum-12-1"));
  const paired = rows.map((row, i) => ({ month: row.month, successDiff: row.success - momentum[i].success,
    returnDiff: row.portfolioReturn - momentum[i].portfolioReturn }));
  const provisional = provisionalRanking(series, asOf, selection.selected, demo);
  const result = {
    protocol: { asOf, demo, universe: TICKERS, top: TOP, minEtf: MIN_ETF, cost: ROUND_TRIP_COST,
      train: `${START_YEAR}-${TRAIN_END}`, validation: `${TRAIN_END + 1}-${VALIDATION_END}`,
      holdout: `2023-${asOf.slice(0, 4)}`, note: "Dati retrospettivi già osservati; non è una verifica indipendente o una raccomandazione." },
    sources: series.map((item) => ({ ticker: item.ticker, archive: item.archive, missingAdjusted: item.missingAdjusted })),
    failures, excludedMonths: scenarios.filter((scenario) => scenario.reason).map(({ rankings, ...item }) => item),
    selection, provisional, holdout: { selected: describe(rows), momentum: describe(momentum),
      pairedSuccessDifference: mean(paired.map((row) => row.successDiff)),
      pairedSuccessCI: bootstrapYears(paired, "successDiff"),
      pairedReturnDifference: mean(paired.map((row) => row.returnDiff)), rows },
  };
  if (output) writeFileSync(resolve(output), JSON.stringify(result, null, 2), { flag: "wx" });
  console.log(`${demo ? "DATI SIMULATI" : "DATI STORICI"} · ETF caricati ${series.length}/${TICKERS.length} · mesi esclusi ${result.excludedMonths.length}`);
  for (const failure of failures) console.error(`${failure.ticker}: ${failure.message}`);
  console.log(`\nScelta ${START_YEAR}-${TRAIN_END}:`);
  for (const row of selection.training) console.log(`  ${row.id}: ${percent(row.success)} (${row.months} mesi)`);
  console.log(`\nConvalida ${TRAIN_END + 1}-${VALIDATION_END}, solo le migliori ${LAST_TRAINING_PICK} ipotesi:`);
  for (const row of selection.validation) console.log(`  ${row.id}: ${percent(row.success)} (${row.months} mesi)`);
  const report = result.holdout;
  console.log(`\nVerifica retrospettiva 2023-${asOf.slice(0, 4)} · ${rows.length} mesi · scelta: ${selection.selected}`);
  console.log(`  Selezioni ETF positive EUR, costo incluso: ${report.selected.positives}/${report.selected.decisions} = ${percent(report.selected.success)}`);
  console.log(`  Momentum 12-1: ${report.momentum.positives}/${report.momentum.decisions} = ${percent(report.momentum.success)}`);
  console.log(`  Differenza media per mese vs momentum: ${points(report.pairedSuccessDifference)}; IC 95% bootstrap per anno: ${report.pairedSuccessCI?.map(points).join(" / ") ?? "n.d."}`);
  console.log(`  Successo portafoglio mensile: ${percent(report.selected.portfolioPositive)}; rendimento medio mensile: ${percent(report.selected.meanReturn)}; drawdown: ${percent(report.selected.maxDrawdown)}`);
  console.log(`  Rendimento medio mensile momentum: ${percent(report.momentum.meanReturn)}; differenza vs tutti: ${points(report.selected.meanReturnAdvantage)}`);
  console.log(`  Vantaggio successo vs tutti gli ammessi: ${points(report.selected.meanSuccessAdvantage)}; IC 95% bootstrap per anno: ${report.selected.successAdvantageCI?.map(points).join(" / ") ?? "n.d."}`);
  console.log(`  Vantaggio successo vs gli altri ETF: ${points(report.selected.meanSuccessAdvantageOverOthers)}; IC 95% bootstrap per anno: ${report.selected.successAdvantageOverOthersCI?.map(points).join(" / ") ?? "n.d."}`);
  console.log(`\nClassifica provvisoria ${provisional.targetMonth} (${provisional.eligible} ETF valutabili): ${provisional.ranking.length ? provisional.ranking.map((item) => `${item.ticker} [${item.lastPriceDate}]`).join(", ") : "dati recenti o mese corrente insufficienti"}`);
  console.log("L'ordine è provvisorio: usa un mese ancora aperto e può cambiare alla chiusura. Non è stato validato con questa tempistica, né è una raccomandazione.");
  console.log("\nAnalisi esplorativa: prezzi revisionati, universo sopravvissuto, ETF correlati, periodi già osservati e molte ipotesi. Il bootstrap usa pochi anni. Nessun potere predittivo dimostrato.");
  if (output) console.log(`Risultati dettagliati: ${resolve(output)}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(`Errore: ${error.message || String(error)}`); process.exitCode = 1; });
}
