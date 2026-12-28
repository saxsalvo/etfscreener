// Confronto retrospettivo esplorativo: non modifica la classifica dell'app.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  buildScenario, describe, evaluateScenario, loadPrices, prepareSeries,
  rankCandidates, shiftMonth, TICKERS, TOP,
} from "./strong-buy-backtest.mjs";
import { EXPLORATORY_WEIGHTS } from "./lib/strong-buy-features.js";

const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const BASELINE = "bassa-volatilita";
const MOMENTUM = "momentum-12-1";
const START = 2009;
const TRAIN_END = 2016;
const VALIDATION_END = 2022;

export const NEW_HYPOTHESES = [
  { id: "volatilita-20", weights: { lowVol20: 1 } },
  { id: "volatilita-120", weights: { lowVol120: 1 } },
  { id: "volatilita-200", weights: { lowVol200: 1 } },
  { id: "volatilita-breve-lunga", weights: { lowVol20: 0.5, lowVol120: 0.5 } },
  { id: "rischio-ribasso-60", weights: { lowDownside60: 1 } },
  { id: "rischio-ribasso-120", weights: { lowDownside120: 1 } },
  { id: "piccola-perdita-massima", weights: { drawdown200: 1 } },
  { id: "giorni-positivi-60", weights: { positiveDays60: 1 } },
  { id: "volatilita-trend", weights: { lowVol: 0.75, trend: 0.25 } },
  { id: "volatilita-momentum-lungo", weights: EXPLORATORY_WEIGHTS },
  { id: "volatilita-momentum-breve", weights: { lowVol: 0.75, momentum3: 0.25 } },
  { id: "volatilita-rimbalzo", weights: { lowVol: 0.75, reversal20: 0.25 } },
];

export function additionalFeatures(series, month) {
  const recent = series.points.filter((point) => point.date < `${month}-01`).slice(-201);
  if (recent.length !== 201 || recent.some((point) => !Number.isFinite(point.value) || point.value <= 0)) {
    throw new Error(`${series.ticker}: storico non valido per ${month}`);
  }
  const returns = recent.slice(1).map((point, index) => Math.log(point.value / recent[index].value));
  const volatility = (values) => {
    const average = mean(values);
    return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
  };
  const downside = (values) => Math.sqrt(mean(values.map((value) => Math.min(value, 0) ** 2)));
  const last60 = returns.slice(-60);
  let peak = recent[0].value, drawdown = 0;
  for (const point of recent) {
    peak = Math.max(peak, point.value);
    drawdown = Math.min(drawdown, point.value / peak - 1);
  }
  return {
    lowVol20: -volatility(returns.slice(-20)),
    lowVol120: -volatility(returns.slice(-120)),
    lowVol200: -volatility(returns),
    lowDownside60: -downside(last60),
    lowDownside120: -downside(returns.slice(-120)),
    drawdown200: drawdown,
    positiveDays60: last60.filter((value) => value > 0).length / last60.length,
    reversal20: -returns.slice(-20).reduce((sum, value) => sum + value, 0),
  };
}

export function researchScenario(series, month) {
  const scenario = buildScenario(series, month);
  if (scenario.reason) return scenario;
  const byTicker = new Map(series.map((item) => [item.ticker, item]));
  const candidates = scenario.candidates.map((candidate) => ({
    ...candidate, ...additionalFeatures(byTicker.get(candidate.ticker), month),
  }));
  const rankings = { ...scenario.rankings };
  for (const hypothesis of NEW_HYPOTHESES) {
    rankings[hypothesis.id] = rankCandidates(candidates, hypothesis).slice(0, TOP);
  }
  return { ...scenario, candidates, rankings };
}

function periodResults(scenarios, first, last, ids) {
  const period = scenarios.filter((scenario) => !scenario.reason &&
    Number(scenario.month.slice(0, 4)) >= first && Number(scenario.month.slice(0, 4)) <= last);
  return ids.map((id) => {
    const rows = period.map((scenario) => evaluateScenario(scenario, id));
    return { id, months: rows.length, success: mean(rows.map((row) => row.success)),
      meanReturn: mean(rows.map((row) => row.portfolioReturn)) };
  }).sort((a, b) => (b.success ?? -Infinity) - (a.success ?? -Infinity) || a.id.localeCompare(b.id));
}

export function chooseResearchHypothesis(scenarios) {
  const training = periodResults(scenarios, START, TRAIN_END, NEW_HYPOTHESES.map(({ id }) => id));
  if (training[0].months < 36) throw new Error("Meno di 36 mesi valutabili nella selezione iniziale");
  const finalists = training.slice(0, 3).map(({ id }) => id);
  const validation = periodResults(scenarios, TRAIN_END + 1, VALIDATION_END, finalists);
  if (validation[0].months < 24) throw new Error("Meno di 24 mesi valutabili nella selezione finale");
  return { training, validation, selected: validation[0].id };
}

export function compareRows(rows, baseline) {
  if (!rows.length || rows.length !== baseline.length ||
      rows.some((row, index) => row.month !== baseline[index].month)) {
    throw new Error("Periodi di confronto mancanti o non allineati");
  }
  const paired = rows.map((row, index) => ({
    month: row.month,
    successDifference: row.success - baseline[index].success,
    returnDifference: row.portfolioReturn - baseline[index].portfolioReturn,
  }));
  const years = [...new Set(paired.map(({ month }) => month.slice(0, 4)))];
  return {
    successDifference: mean(paired.map((row) => row.successDifference)),
    returnDifference: mean(paired.map((row) => row.returnDifference)),
    byYear: years.map((year) => {
      const current = paired.filter((row) => row.month.startsWith(year));
      const rest = paired.filter((row) => !row.month.startsWith(year));
      return { year, months: current.length,
        successDifference: mean(current.map((row) => row.successDifference)),
        returnDifference: mean(current.map((row) => row.returnDifference)),
        successDifferenceWithoutYear: mean(rest.map((row) => row.successDifference)) };
    }),
  };
}

const percent = (value) => value == null ? "n.d." : `${(100 * value).toFixed(2)}%`;
const points = (value) => value == null ? "n.d." : `${(100 * value).toFixed(2)} pp`;

export async function main(args = process.argv.slice(2)) {
  const demo = args.includes("--demo");
  const outputArgs = args.filter((arg) => arg.startsWith("--output="));
  if (outputArgs.length > 1 || args.some((arg) => arg !== "--demo" && !arg.startsWith("--output="))) {
    throw new Error("Uso: node strong-buy-research.mjs [--demo] [--output=nuovo-file.json]");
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
  for (let month = `${START}-01`; month < asOf.slice(0, 7); month = shiftMonth(month, 1)) {
    scenarios.push(researchScenario(series, month));
  }
  const selection = chooseResearchHypothesis(scenarios);
  const holdout = scenarios.filter((scenario) => !scenario.reason && Number(scenario.month.slice(0, 4)) > VALIDATION_END);
  const selectedRows = holdout.map((scenario) => evaluateScenario(scenario, selection.selected));
  const baselineRows = holdout.map((scenario) => evaluateScenario(scenario, BASELINE));
  const momentumRows = holdout.map((scenario) => evaluateScenario(scenario, MOMENTUM));
  const exploratoryAll = NEW_HYPOTHESES.map(({ id }) => {
    const rows = holdout.map((scenario) => evaluateScenario(scenario, id));
    return { id, metrics: describe(rows), comparison: compareRows(rows, baselineRows) };
  }).sort((a, b) => b.metrics.success - a.metrics.success || a.id.localeCompare(b.id));
  const result = {
    protocol: { asOf, demo, universe: TICKERS, top: TOP, cost: 0.001,
      training: "2009-2016", validation: "2017-2022", retrospective: `2023-${asOf.slice(0, 4)}`,
      hypotheses: NEW_HYPOTHESES,
      note: "Periodi già osservati, selezione multipla e prezzi revisionati: nessuna verifica indipendente o raccomandazione. La classifica exploratoryAll è scelta a posteriori sullo stesso periodo." },
    sources: series.map((item) => ({ ticker: item.ticker, archive: item.archive, missingAdjusted: item.missingAdjusted })),
    failures,
    excludedMonths: scenarios.filter((scenario) => scenario.reason).map(({ rankings, ...item }) => item),
    selection,
    retrospective: {
      selected: describe(selectedRows), baseline: describe(baselineRows), momentum: describe(momentumRows),
      comparison: compareRows(selectedRows, baselineRows), exploratoryAll, selectedRows, baselineRows, momentumRows,
    },
  };
  if (output) writeFileSync(resolve(output), JSON.stringify(result, null, 2), { flag: "wx" });
  console.log(`${demo ? "DATI SIMULATI" : "DATI STORICI"} · ETF ${series.length}/${TICKERS.length} · mesi esclusi ${result.excludedMonths.length}`);
  for (const failure of failures) console.error(`${failure.ticker}: ${failure.message}`);
  console.log("\nIpotesi iniziali (2009-2016):");
  for (const row of selection.training) console.log(`  ${row.id}: ${percent(row.success)} (${row.months} mesi)`);
  console.log("\nSelezione finale delle tre migliori (2017-2022):");
  for (const row of selection.validation) console.log(`  ${row.id}: ${percent(row.success)} (${row.months} mesi)`);
  const report = result.retrospective;
  console.log(`\nConfronto retrospettivo 2023-${asOf.slice(0, 4)} · ${selectedRows.length} mesi · scelta: ${selection.selected}`);
  for (const [label, metrics] of [["Nuova ipotesi", report.selected], ["Bassa volatilità 60", report.baseline], ["Momentum 12-1", report.momentum]]) {
    console.log(`  ${label}: successo ${metrics.positives}/${metrics.decisions} = ${percent(metrics.success)}; rendimento medio ${percent(metrics.meanReturn)}; drawdown ${percent(metrics.maxDrawdown)}`);
  }
  console.log(`  Differenza successo vs bassa volatilità: ${points(report.comparison.successDifference)}; rendimento: ${points(report.comparison.returnDifference)}`);
  for (const year of report.comparison.byYear) {
    console.log(`  ${year.year}: successo ${points(year.successDifference)}; senza questo anno ${points(year.successDifferenceWithoutYear)} (${year.months} mesi)`);
  }
  console.log("\nTutte le nuove ipotesi ordinate a posteriori sul periodo 2023 in avanti (non una verifica):");
  for (const item of report.exploratoryAll) {
    console.log(`  ${item.id}: successo ${percent(item.metrics.success)}, rendimento ${percent(item.metrics.meanReturn)}, differenza successo ${points(item.comparison.successDifference)}`);
  }
  console.log(`  Sensibilità annuale della migliore a posteriori (${report.exploratoryAll[0].id}):`);
  for (const year of report.exploratoryAll[0].comparison.byYear) {
    console.log(`    ${year.year}: successo ${points(year.successDifference)}; senza questo anno ${points(year.successDifferenceWithoutYear)} (${year.months} mesi)`);
  }
  console.log("\nRicerca esplorativa su periodi già osservati: non dimostra capacità predittiva futura.");
  if (output) console.log(`Risultati dettagliati: ${resolve(output)}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(`Errore: ${error.message || String(error)}`); process.exitCode = 1; });
}
