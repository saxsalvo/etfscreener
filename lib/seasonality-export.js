import { researchAdmissionReason, researchNotice, researchTheme, researchUcitsAlternative } from "./seasonality-notices.js";

const EXCEL_MAX_ROWS = 1048576;

const LABELS = {
  ticker: ["Ticker", "Ticker"], name: ["Nome strumento", "Instrument name"], reference: ["Riferimento liquidità", "Cash reference"],
  startDate: ["Data ingresso prevista", "Scheduled entry date"], endDate: ["Data uscita prevista", "Scheduled exit date"],
  zoneStart: ["Inizio zona", "Zone start"], zoneEnd: ["Fine zona", "Zone end"], durationDays: ["Durata giorni", "Duration days"],
  zoneWindows: ["Candidate nella zona", "Candidates in zone"], zoneAdmitted: ["Candidate ammesse nella zona", "Admitted candidates in zone"],
  admitted: ["Ammessa", "Admitted"], reasons: ["Motivi esclusione", "Exclusion reasons"], notice: ["Avviso storico", "History warning"],
  assessment: ["Indicatore spiegato", "Explained indicator"],
  noticeDate: ["Data evento storico", "History event date"], noticeSource: ["Fonte evento storico", "History event source"],
  indexChangeDate: ["Data cambio indice", "Index change date"], ucitsEquivalent: ["Alternativa UCITS indicativa", "Indicative UCITS alternative"],
  ucitsSource: ["Fonte alternativa UCITS", "UCITS alternative source"], ucitsOriginalSource: ["Fonte indice originale", "Original benchmark source"],
  theme: ["Gruppo tematico", "Theme group"], categories: ["Categorie indicative", "Indicative categories"],
  score: ["Successo minimo iniziale", "Minimum training win rate"], ranking: ["Punteggio iniziale euristico", "Heuristic training score"],
  rating: ["Indicatore", "Indicator"], selection: ["Scelta", "Selection"], comparison: ["Confronto", "Comparison"],
  finalCheck: ["Controllo esplorativo", "Exploratory check"], allHistory: ["Tutto lo storico disponibile", "All available history"],
  holdout: ["Storico successivo complessivo", "Combined subsequent history"], baseline: ["Periodi ordinari iniziali", "Ordinary training periods"],
  comparisonBaseline: ["Periodi ordinari nel confronto", "Ordinary periods in comparison"], currentContext: ["Contesto attuale", "Current context"],
  similar: ["Casi simili", "Similar cases"], stability: ["Stabilità", "Stability"], admission: ["Ammissione", "Admission"],
  eligible: ["Ammessa", "Admitted"], advantage: ["Vantaggio in punti percentuali", "Advantage in percentage points"],
  samples: ["Numero casi", "Number of cases"], successRate: ["Successo", "Win rate"], average: ["Rendimento medio", "Average return"],
  median: ["Mediana", "Median"], worst: ["Rendimento peggiore", "Worst return"], best: ["Rendimento migliore", "Best return"],
  dispersion: ["Dispersione", "Dispersion"], available: ["Disponibile o anni osservati", "Available or observed years"],
  required: ["Anni richiesti", "Required years"], fullSpan: ["Orizzonte coperto", "Full horizon covered"], sufficient: ["Storico sufficiente", "Sufficient history"],
  bull: ["Regime bull", "Bull regime"], bear: ["Regime bear", "Bear regime"], unknown: ["Regime sconosciuto", "Unknown regime"],
  firstYear: ["Primo anno", "First year"], lastYear: ["Ultimo anno", "Last year"], complete: ["Periodo completo", "Complete period"],
  years: ["Anni", "Years"], windows: ["Periodi ordinari", "Ordinary windows"], horizon: ["Orizzonte anni", "Horizon years"],
  sampleSuccessRate: ["Successo casi confrontabili", "Matched sample win rate"], stable: ["Varianti stabili", "Stable variants"],
  valid: ["Varianti valutabili", "Evaluable variants"], regime: ["Regime SPY", "SPY regime"], trend: ["Trend ETF", "ETF trend"],
  priceDate: ["Data prezzo ETF", "ETF price date"], benchmarkDate: ["Data prezzo SPY", "SPY price date"],
  qualifyingWindows: ["Finestre dopo filtri iniziali", "Windows passing initial filters"], eligibleWindows: ["Finestre con storico sufficiente", "Windows with sufficient history"],
  admittedWindows: ["Finestre ammesse", "Admitted windows"], firstPriceDate: ["Prima quotazione rettificata", "First adjusted quote"],
  lastPriceDate: ["Ultima quotazione rettificata", "Last adjusted quote"], fetchedAt: ["Data acquisizione", "Fetch timestamp"],
  asOf: ["Data di riferimento", "As-of date"], splitYear: ["Ultimo anno di scelta", "Selection cutoff year"],
  missingAdjusted: ["Quotazioni ETF escluse", "Excluded ETF quotes"], missingBenchmarkAdjusted: ["Quotazioni SPY escluse", "Excluded SPY quotes"],
  benchmarkError: ["Errore SPY", "SPY error"], metadataError: ["Errore metadati", "Metadata error"],
  currency: ["Valuta di quotazione", "Trading currency"], inceptionDate: ["Data lancio fondo", "Fund inception date"],
  expenseRatio: ["TER annuo", "Annual expense ratio"], fx: ["Cambio", "Exchange rate"], pair: ["Coppia", "Pair"], rate: ["Cambio EUR/USD", "EUR/USD rate"],
  date: ["Data", "Date"], error: ["Errore", "Error"], correlation: ["Correlazione SPY", "SPY correlation"],
  value: ["Valore", "Value"], lastDate: ["Ultima data", "Last date"], status: ["Stato", "Status"], resultCount: ["Zone caricate", "Loaded zones"],
  qualityKind: ["Tipo problema", "Issue type"], year: ["Anno iniziale", "Start year"], entryDate: ["Seduta ingresso", "Entry session"],
  series: ["Serie interessata", "Affected series"],
  exitDate: ["Seduta uscita", "Exit session"], returnPct: ["Rendimento", "Return"], priorReturn: ["Trend precedente", "Prior return"],
  sample: ["Campione", "Sample"], day: ["Giorno dalla data prevista", "Days from scheduled start"],
  campo: ["Parametro", "Parameter"], valore: ["Valore", "Value"], sheet: ["Foglio", "Sheet"],
  column: ["Colonna", "Column"], meaning: ["Significato", "Meaning"], technical: ["Campo tecnico", "Technical field"],
  scope: ["Universo", "Universe"], mode: ["Modalità", "Mode"], start: ["Dal", "From"], end: ["Al", "To"],
  coveragePct: ["Copertura minima", "Minimum coverage"], minimumSuccessPct: ["Successo minimo iniziale", "Minimum initial win rate"],
  minimumAveragePct: ["Rendimento medio minimo", "Minimum average return"], selectionThroughYear: ["Scelta fino all'anno", "Selection through year"],
  requestedTickers: ["Strumenti richiesti", "Requested instruments"], completedResponses: ["Risposte complete", "Completed responses"],
  errors: ["Errori", "Errors"], cancelled: ["Analisi interrotta", "Analysis cancelled"], startedAt: ["Inizio analisi UTC", "Analysis start UTC"],
  finishedAt: ["Fine analisi UTC", "Analysis end UTC"], note: ["Ambito esportazione", "Export scope"], costs: ["Costi", "Costs"], sampleNote: ["Avvertenza sui campioni", "Sample warning"],
};

const DESCRIPTIONS = {
  ticker: ["Simbolo Yahoo dello strumento; identifica le righe relative allo stesso ETF.", "Yahoo instrument symbol; identifies rows for the same ETF."],
  name: ["Nome dello strumento riportato da Yahoo, quando disponibile.", "Instrument name from Yahoo when available."],
  reference: ["Vero per SHV o BIL, riferimenti di liquidità esclusi dalla classifica.", "True for SHV or BIL, cash references excluded from ranking."],
  theme: ["Gruppo tematico indicativo; non misura correlazione e non aggrega i rendimenti.", "Indicative theme group; it does not measure correlation or aggregate returns."],
  zoneStart: ["Prima data dell'unione di candidate sovrapposte o consecutive; non è necessariamente l'ingresso scelto.", "First date of merged overlapping or consecutive candidates; not necessarily the selected entry."],
  zoneEnd: ["Ultima data dell'unione di candidate sovrapposte o consecutive; non è necessariamente l'uscita scelta.", "Last date of merged overlapping or consecutive candidates; not necessarily the selected exit."],
  startDate: ["Data di ingresso prevista della finestra rappresentativa, non una seduta garantita.", "Scheduled entry date of the representative window, not a guaranteed session."],
  endDate: ["Data di uscita prevista della finestra rappresentativa, non una seduta garantita.", "Scheduled exit date of the representative window, not a guaranteed session."],
  admitted: ["Supera tutte le soglie del confronto e della stabilità iniziale; non prova efficacia futura.", "Meets all comparison and training stability thresholds; does not prove future effectiveness."],
  reasons: ["Motivi per cui la finestra rappresentativa non supera le soglie.", "Reasons the representative window does not meet the thresholds."],
  assessment: ["Indicatore descrittivo e motivo; il controllo esplorativo non modifica la classifica.", "Descriptive indicator and reason; the exploratory check does not change ranking."],
  zoneWindows: ["Numero di candidate iniziali unite nella zona; non sono singole operazioni.", "Number of initial candidates merged into the zone; not individual trades."],
  zoneAdmitted: ["Numero di candidate della zona che superano le soglie.", "Number of candidates in the zone passing the thresholds."],
  durationDays: ["Durata della finestra rappresentativa in giorni di calendario.", "Duration of the representative window in calendar days."],
  samples: ["Numero di osservazioni storiche valide per il campione indicato.", "Number of valid historical observations in the stated sample."],
  firstYear: ["Primo anno di uscita incluso nel periodo.", "First exit year included in the period."],
  lastYear: ["Ultimo anno di uscita incluso nel periodo.", "Last exit year included in the period."],
  complete: ["Vero quando l'intero periodo indicato è già terminato.", "True when the entire stated period has ended."],
  available: ["Disponibilità della verifica, oppure numero di anni osservati per gli orizzonti.", "Availability of the check, or observed years for horizons."],
  sufficient: ["L'orizzonte iniziale soddisfa copertura, estensione e numero minimo di casi.", "The training horizon meets coverage, span and minimum sample requirements."],
  fullSpan: ["Lo storico copre l'inizio dell'orizzonte iniziale.", "The history covers the beginning of the training horizon."],
  required: ["Numero minimo di anni osservati richiesto dalla copertura.", "Minimum observed years required by coverage."],
  successRate: ["Percentuale di rendimenti strettamente positivi.", "Percentage of strictly positive returns."],
  sampleSuccessRate: ["Successo dei soli anni confrontabili con periodi ordinari.", "Win rate for years matched to ordinary periods."],
  advantage: ["Successo dei casi confrontabili meno successo medio dei periodi ordinari, in punti percentuali.", "Matched sample win rate minus mean ordinary-period win rate, in percentage points."],
  average: ["Media dei rendimenti non annualizzati.", "Mean non-annualized return."],
  median: ["Mediana dei rendimenti non annualizzati.", "Median non-annualized return."],
  worst: ["Peggiore rendimento osservato, non perdita futura massima garantita.", "Worst observed return, not a guaranteed maximum future loss."],
  dispersion: ["Deviazione standard dei rendimenti, non volatilità annualizzata.", "Standard deviation of returns, not annualized volatility."],
  stable: ["Varianti ±3 giorni che rispettano i criteri di stabilità iniziali.", "±3-day variants meeting the training stability criteria."],
  valid: ["Varianti ±3 giorni valutabili, su un massimo di 48.", "Evaluable ±3-day variants, out of at most 48."],
  windows: ["Numero di periodi ordinari validi e sovrapposti usati nel confronto.", "Number of valid overlapping ordinary periods used in comparison."],
  years: ["Numero di anni confrontabili oppure lunghezza dell'orizzonte, secondo il foglio.", "Number of matched years or horizon length, depending on the sheet."],
  year: ["Anno iniziale della finestra storica; può precedere l'anno di uscita.", "Historical window start year; may precede the exit year."],
  entryDate: ["Prima seduta valida a partire dall'ingresso previsto.", "First valid session on or after scheduled entry."],
  exitDate: ["Ultima seduta valida entro l'uscita prevista; determina il periodo di confronto.", "Last valid session on or before scheduled exit; determines the comparison period."],
  returnPct: ["Rendimento non annualizzato fra chiusure rettificate di ingresso e uscita.", "Non-annualized return between adjusted entry and exit closes."],
  priorReturn: ["Rendimento ETF dalla chiusura di 20 sedute prima all'ingresso.", "ETF return from 20 sessions before entry to the entry close."],
  day: ["Giorni di calendario dalla data iniziale prevista al punto della curva.", "Calendar days from scheduled start to the curve point."],
  sample: ["Appartenenza a scelta, confronto, controllo esplorativo o storico completo; lo stesso anno può apparire in più campioni.", "Selection, comparison, exploratory check or all history; the same year may appear in multiple samples."],
  regime: ["Classificazione SPY rispetto alla SMA200 alla seduta di ingresso; vuoto se sconosciuta.", "SPY classification relative to its 200-session SMA at entry; blank if unknown."],
  trend: ["Trend ETF prima dell'ingresso o attuale secondo il contesto della colonna.", "ETF trend before entry or current trend, depending on column context."],
  score: ["Minimo successo tra gli orizzonti iniziali sufficienti; non è il nuovo ordinamento.", "Minimum win rate across sufficient training horizons; not the new ordering."],
  ranking: ["Vecchio punteggio euristico iniziale usato per l'intensità della mappa, non per la classifica.", "Old training heuristic used for map intensity, not ranking."],
  expenseRatio: ["TER annuo da Yahoo quando disponibile; non è sottratto nuovamente dai rendimenti.", "Annual expense ratio from Yahoo when available; not subtracted again from returns."],
  correlation: ["Correlazione descrittiva con SPY sugli ultimi 252 rendimenti giornalieri comuni; nelle rispettive valute.", "Descriptive correlation with SPY over the latest 252 common daily returns, in respective currencies."],
  fx: ["Cambio EUR/USD di Yahoo alla data indicata; i rendimenti non sono convertiti.", "Yahoo EUR/USD rate at the stated date; returns are not converted."],
  missingAdjusted: ["Quotazioni prive di chiusura rettificata valida, escluse.", "Quotes without a valid adjusted close, excluded."],
  missingBenchmarkAdjusted: ["Quotazioni SPY prive di chiusura rettificata valida, escluse.", "SPY quotes without a valid adjusted close, excluded."],
  notice: ["Avviso verificato sulla storia dello strumento; elenco non esaustivo.", "Verified instrument history warning; list is not exhaustive."],
  ucitsEquivalent: ["Alternativa UCITS con lo stesso indice, verificata su un piccolo elenco; costi, valuta, dividendi, domicilio e fiscalità possono differire. Non è una raccomandazione.", "UCITS alternative with the same index, verified for a small list; costs, currency, dividends, domicile and taxes can differ. Not a recommendation."],
  qualityKind: ["Temporaneo da ritentare, causa non verificata o dato mancante; non dimostra l'inesistenza del ticker.", "Temporary/retry, unverified cause or missing data; does not prove a ticker is nonexistent."],
  series: ["Serie a cui appartiene la quotazione esclusa: ETF o SPY.", "Series containing the excluded quote: ETF or SPY."],
  error: ["Messaggio originale del fornitore o dell'applicazione; può non identificare con certezza la causa.", "Original provider or application message; it may not identify the cause with certainty."],
  status: ["Esito della richiesta per lo strumento, distinto dal risultato di investimento.", "Instrument request outcome, distinct from investment outcome."],
  indexChangeDate: ["Data di cambio indice verificata, quando disponibile; campo vuoto se non noto.", "Verified index-change date when available; blank if unknown."],
  noticeDate: ["Data dell'evento storico citato, non necessariamente un cambio indice.", "Date of the cited historical event, not necessarily an index change."],
  inceptionDate: ["Data di lancio del fondo da Yahoo; vuota quando non disponibile.", "Fund inception date from Yahoo; blank when unavailable."],
  currency: ["Valuta di quotazione comunicata da Yahoo; non coincide necessariamente con il rischio valutario sottostante.", "Trading currency reported by Yahoo; not necessarily the currency exposure of underlying assets."],
};

const PERCENT_FIELDS = new Set(["successRate", "sampleSuccessRate", "average", "median", "worst", "best", "dispersion", "score", "returnPct", "priorReturn", "expenseRatio"]);
const DATE_FIELDS = new Set(["startDate", "endDate", "zoneStart", "zoneEnd", "firstPriceDate", "lastPriceDate", "entryDate", "exitDate", "priceDate", "benchmarkDate", "inceptionDate", "noticeDate", "indexChangeDate", "asOf", "lastDate", "date"]);

function labelFor(key, lang) {
  return key.split(".").map((part) => LABELS[part]?.[lang === "it" ? 0 : 1] || part).join(" · ");
}

function describe(key, lang) {
  const parts = key.split(".");
  const description = DESCRIPTIONS[key] || DESCRIPTIONS[parts.at(-1)] || DESCRIPTIONS[parts[0]];
  return description ? description[lang === "it" ? 0 : 1] : `${labelFor(key, lang)} (${key}).`;
}

function flatten(value, prefix = "", target = {}, excluded = new Set()) {
  for (const [key, item] of Object.entries(value)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (excluded.has(name)) continue;
    if (Array.isArray(item)) throw new Error(`Unexpected array: ${name}`);
    if (item != null && typeof item === "object") flatten(item, name, target, excluded);
    else target[name] = item;
  }
  return target;
}

function columnsFor(records, initial = []) {
  const keys = new Set(initial);
  for (const record of records) for (const key of Object.keys(record)) keys.add(key);
  return [...keys];
}

export function createResearchSheetWriter(sheets, name, columns, maxRows = EXCEL_MAX_ROWS, lang = "it", glossary = null) {
  if (!Number.isInteger(maxRows) || maxRows < 2 || maxRows > EXCEL_MAX_ROWS) throw new Error("Invalid worksheet row limit");
  if (glossary) for (const column of columns) glossary.push({ sheet: name, column: labelFor(column, lang), technical: column, meaning: describe(column, lang) });
  let sheet;
  let part = 0;
  function nextSheet() {
    part += 1;
    const suffix = part === 1 ? "" : ` ${part}`;
    sheet = { sheet: `${name.slice(0, 31 - suffix.length)}${suffix}`, stickyRowsCount: 1,
      autoFilter: { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } },
      data: [columns.map((key) => ({ value: labelFor(key, lang), fontWeight: "bold" }))] };
    sheets.push(sheet);
  }
  nextSheet();
  return {
    add(record) {
      if (sheet.data.length >= maxRows) nextSheet();
      const values = columns.map((column) => {
        const value = record[column];
        if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`Invalid number in ${name}: ${column}`);
        if (typeof value === "string" && value.length > 32767) throw new Error(`Cell text too long in ${name}: ${column}`);
        const leaf = column.split(".").at(-1);
        if (typeof value === "number" && PERCENT_FIELDS.has(leaf)) return { value: value / 100, format: "0.00%" };
        if (typeof value === "number" && leaf === "advantage") return { value, format: '0.00 "pp"' };
        if (typeof value === "string" && DATE_FIELDS.has(leaf) && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return { value: new Date(`${value}T00:00:00Z`), format: "dd/mm/yyyy" };
        }
        if (typeof value === "string" && leaf === "fetchedAt" && Number.isFinite(Date.parse(value))) {
          return { value: new Date(value), format: "dd/mm/yyyy hh:mm" };
        }
        return value ?? null;
      });
      sheet.data.push(values);
      sheet.autoFilter.to.row = sheet.data.length;
    },
  };
}

export async function buildResearchWorkbook({ progress, reports, failures, rows, lang, categories }) {
  const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
  const sheets = [];
  const glossary = [];
  const it = lang === "it";
  const label = (italian, english) => it ? italian : english;
  const writer = (name, columns) => createResearchSheetWriter(sheets, name, columns, EXCEL_MAX_ROWS, lang, glossary);
  const reportMap = new Map(reports.map((report) => [report.ticker, report]));
  const failureMap = new Map(failures.map((failure) => [failure.ticker, failure]));

  const summaryRecords = rows.map((row) => {
    const report = reportMap.get(row.ticker) || {};
    const notice = researchNotice(row.ticker, lang);
    const alternative = researchUcitsAlternative(row.ticker);
    const weakFinal = row.finalCheck.complete && row.finalCheck.available && (row.finalCheck.successRate < 60 || row.finalCheck.median <= 0);
    return flatten({
      ticker: row.ticker, name: row.name, reference: row.reference, theme: researchTheme(row.ticker) === "health" ? label("Salute e biotech", "Health and biotech") : researchTheme(row.ticker) === "gold" ? label("Oro fisico", "Physical gold") : null,
      zoneStart: row.zoneStart, zoneEnd: row.zoneEnd, startDate: row.startDate, endDate: row.endDate,
      admitted: row.reference ? false : row.admission.eligible, reasons: row.reference ? label("Riferimento liquidità", "Cash reference") : row.admission.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; "),
      assessment: row.reference ? label("Riferimento liquidità", "Cash reference") : row.admission.eligible
        ? weakFinal ? label("Indicatori misti: controllo esplorativo debole", "Mixed indicators: weak exploratory check") : label("Soglie superate, campione ridotto", "Thresholds met, small sample")
        : row.admission.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; "),
      comparison: { successRate: row.comparison.successRate, samples: row.comparison.samples, median: row.comparison.median, worst: row.comparison.worst },
      finalCheck: { firstYear: row.finalCheck.firstYear, lastYear: row.finalCheck.lastYear, complete: row.finalCheck.complete,
        successRate: row.finalCheck.successRate, samples: row.finalCheck.samples, median: row.finalCheck.median, worst: row.finalCheck.worst },
      admission: { advantage: row.admission.advantage }, stability: row.stability,
      notice: notice?.text, noticeDate: notice?.date, noticeSource: notice?.source,
      indexChangeDate: row.ticker === "XMHQ" ? notice?.date : null, ucitsEquivalent: alternative?.ticker,
      ucitsSource: alternative?.source, ucitsOriginalSource: alternative?.originalSource,
      currency: report.currency, inceptionDate: report.inceptionDate, expenseRatio: report.expenseRatio,
      correlation: report.correlation, fx: report.fx,
    });
  });
  const summary = writer(label("Sintesi", "Summary"), columnsFor(summaryRecords, [
    "ticker", "name", "reference", "theme", "zoneStart", "zoneEnd", "startDate", "endDate", "admitted", "reasons", "assessment",
    "comparison.successRate", "comparison.samples", "comparison.median", "comparison.worst", "admission.advantage", "stability.stable", "stability.valid",
    "finalCheck.firstYear", "finalCheck.lastYear", "finalCheck.complete", "finalCheck.successRate", "finalCheck.samples", "finalCheck.median", "finalCheck.worst",
    "notice", "noticeDate", "noticeSource", "indexChangeDate", "ucitsEquivalent", "ucitsSource", "ucitsOriginalSource", "currency", "inceptionDate", "expenseRatio",
    "correlation.value", "correlation.samples", "correlation.lastDate", "fx.pair", "fx.rate", "fx.date", "fx.error",
  ]));
  for (const record of summaryRecords) summary.add(record);

  const parameters = [
    ["scope", progress.scope], ["mode", progress.mode], ["start", progress.start], ["end", progress.end],
    ["regime", progress.regime], ["trend", progress.trend], ["coveragePct", Number(progress.coverage)],
    ["minimumSuccessPct", progress.mode === "search" ? Number(progress.minSuccess) : null],
    ["minimumAveragePct", progress.minAverage === "" ? null : Number(progress.minAverage)],
    ["selectionThroughYear", Number(progress.splitYear)], ["requestedTickers", progress.total],
    ["completedResponses", reports.length], ["errors", failures.length], ["cancelled", progress.cancelled],
    ["startedAt", progress.startedAt], ["finishedAt", progress.finishedAt],
    ["note", label("Una riga per zona e finestra rappresentativa. Le altre candidate e l'analisi giornaliera/mensile separata non sono incluse.", "One row per zone and representative window. Other candidates and separate daily/monthly analysis are not included.")],
    ["sampleNote", label("Scelta fino all'anno indicato; confronto nei 5 anni successivi; controllo esplorativo nei 5 anni seguenti, non indipendente se già osservato.", "Selection through the cutoff; comparison in the next 5 years; exploratory check in the following 5 years, not independent if already observed.")],
    ["costs", label("Rendimenti lordi da chiusure rettificate, senza costi di negoziazione o tasse; TER annuo solo informativo.", "Returns from adjusted closes exclude trading costs and taxes; annual expense ratio is informational only.")],
  ];
  const analysis = writer(label("Analisi", "Analysis"), ["campo", "valore"]);
  for (const [campo, valore] of parameters) {
    let formatted = valore;
    if (typeof valore === "number" && ["coveragePct", "minimumSuccessPct", "minimumAveragePct"].includes(campo)) formatted = { value: valore / 100, format: "0.00%" };
    if (typeof valore === "string" && ["start", "end"].includes(campo)) formatted = { value: new Date(`${valore}T00:00:00Z`), format: "dd/mm/yyyy" };
    analysis.add({ campo: labelFor(campo, lang), valore: formatted });
  }

  const instruments = progress.tickers.map((ticker) => {
    const report = reportMap.get(ticker);
    const failure = failureMap.get(ticker);
    const { missingAdjustedDates, missingBenchmarkAdjustedDates, ...metadata } = report || {};
    return flatten({
      ticker, reference: ["SHV", "BIL"].includes(ticker), categories: categories[ticker] || "",
      status: report ? (report.resultCount ? label("analizzato", "analyzed") : label("nessun risultato", "no results")) : failure ? label("errore", "error") : label("non completato", "not completed"),
      error: failure?.message ?? null, ...metadata,
    });
  });
  const instrumentsSheet = writer(label("Strumenti", "Instruments"), columnsFor(instruments, ["ticker", "reference", "categories", "status", "error"]));
  for (const record of instruments) instrumentsSheet.add(record);

  const qualityRecords = progress.tickers.flatMap((ticker) => {
    const report = reportMap.get(ticker);
    const failure = failureMap.get(ticker);
    if (failure) return [{ ticker, qualityKind: failure.kind === "temporary" ? label("temporaneo: ritentare", "temporary: retry") : label("causa non verificata", "unverified cause"), error: failure.message }];
    if (!report) return [{ ticker, qualityKind: label("non completato", "not completed") }];
    const issues = [];
    if (report.missingAdjusted || report.missingBenchmarkAdjusted || report.benchmarkError || report.metadataError || report.fx?.error ||
        report.inceptionDate == null || report.expenseRatio == null || report.correlation?.value == null) {
      issues.push({ ticker, qualityKind: label("dati mancanti", "missing data"), missingAdjusted: report.missingAdjusted, missingBenchmarkAdjusted: report.missingBenchmarkAdjusted,
        benchmarkError: report.benchmarkError, metadataError: report.metadataError, "fx.error": report.fx?.error,
        inceptionDate: report.inceptionDate, expenseRatio: report.expenseRatio, correlation: report.correlation?.value });
    }
    for (const date of report.missingAdjustedDates || []) issues.push({ ticker, series: ticker, qualityKind: label("chiusura rettificata non valida", "invalid adjusted close"), date });
    for (const date of report.missingBenchmarkAdjustedDates || []) issues.push({ ticker, series: "SPY", qualityKind: label("chiusura rettificata non valida", "invalid adjusted close"), date });
    return issues;
  });
  const quality = writer(label("Qualità dati", "Data quality"), columnsFor(qualityRecords, ["ticker", "series", "date", "qualityKind", "error", "missingAdjusted", "missingBenchmarkAdjusted", "benchmarkError", "metadataError", "fx.error"]));
  for (const record of qualityRecords) quality.add(record);

  const excluded = new Set(["periods", "observations", "holdout.observations", "comparison.observations", "finalCheck.observations", "allHistory.observations", "admission.reasons"]);
  const windowRecords = rows.map((row) => flatten({ ...row, reasons: row.admission.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; ") }, "", {}, excluded));
  const windowSheet = writer(label("Finestre", "Windows"), columnsFor(windowRecords, ["ticker", "name", "reference", "startDate", "endDate"]));
  for (const record of windowRecords) windowSheet.add(record);

  const periodRecords = rows.flatMap((row) => Object.entries(row.periods).map(([years, stats]) => flatten({
    ticker: row.ticker, reference: row.reference, startDate: row.startDate, endDate: row.endDate, years: Number(years), ...stats,
  })));
  const periodSheet = writer(label("Orizzonti", "Horizons"), columnsFor(periodRecords, ["ticker", "reference", "startDate", "endDate", "years"]));
  for (const record of periodRecords) periodSheet.add(record);

  const observations = writer(label("Osservazioni", "Observations"), ["ticker", "reference", "startDate", "endDate", "sample", "year", "entryDate", "exitDate", "returnPct", "regime", "priorReturn", "trend"]);
  const paths = writer(label("Curve", "Paths"), ["ticker", "reference", "startDate", "endDate", "year", "day", "returnPct"]);
  for (const row of rows) {
    const identity = { ticker: row.ticker, reference: row.reference, startDate: row.startDate, endDate: row.endDate };
    for (const [sample, records] of [[label("scelta", "selection"), row.observations], [label("confronto", "comparison"), row.comparison.observations], [label("controllo esplorativo", "exploratory check"), row.finalCheck.observations], [label("tutto lo storico", "all history"), row.allHistory.observations]]) {
      for (const record of records) {
        const { path, ...data } = record;
        observations.add({ ...identity, sample, ...data });
        for (const point of path || []) paths.add({ ...identity, year: record.year, ...point });
      }
    }
  }
  const glossaryName = label("Legenda", "Glossary");
  for (const column of ["sheet", "column", "technical", "meaning"]) glossary.push({ sheet: glossaryName, column: labelFor(column, lang), technical: column, meaning: describe(column, lang) });
  const dictionary = createResearchSheetWriter(sheets, glossaryName, ["sheet", "column", "technical", "meaning"], EXCEL_MAX_ROWS, lang);
  for (const entry of glossary) dictionary.add(entry);
  return writeExcelFile(sheets).toArrayBuffer();
}
