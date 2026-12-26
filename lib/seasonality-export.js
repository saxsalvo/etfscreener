const EXCEL_MAX_ROWS = 1048576;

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

export function createResearchSheetWriter(workbook, name, columns, maxRows = EXCEL_MAX_ROWS) {
  if (!Number.isInteger(maxRows) || maxRows < 2 || maxRows > EXCEL_MAX_ROWS) throw new Error("Invalid worksheet row limit");
  let sheet;
  let part = 0;
  function nextSheet() {
    part += 1;
    const suffix = part === 1 ? "" : ` ${part}`;
    sheet = workbook.addWorksheet(`${name.slice(0, 31 - suffix.length)}${suffix}`, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.addRow(columns);
    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  }
  nextSheet();
  return {
    add(record) {
      if (sheet.rowCount >= maxRows) nextSheet();
      const values = columns.map((column) => {
        const value = record[column];
        if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`Invalid number in ${name}: ${column}`);
        if (typeof value === "string" && value.length > 32767) throw new Error(`Cell text too long in ${name}: ${column}`);
        return value ?? null;
      });
      sheet.addRow(values);
    },
  };
}

export async function buildResearchWorkbook({ progress, reports, failures, rows, lang, categories }) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const it = lang === "it";
  const label = (italian, english) => it ? italian : english;
  const parameters = [
    ["scope", progress.scope], ["mode", progress.mode], ["start", progress.start], ["end", progress.end],
    ["regime", progress.regime], ["trend", progress.trend], ["coveragePct", Number(progress.coverage)],
    ["minimumSuccessPct", progress.mode === "search" ? Number(progress.minSuccess) : null],
    ["minimumAveragePct", progress.minAverage === "" ? null : Number(progress.minAverage)],
    ["selectionThroughYear", Number(progress.splitYear)], ["requestedTickers", progress.total],
    ["completedResponses", reports.length], ["errors", failures.length], ["cancelled", progress.cancelled],
    ["startedAt", progress.startedAt], ["finishedAt", progress.finishedAt],
    ["note", label("Solo risultati caricati: in ricerca fino a 5 finestre per strumento; l'analisi giornaliera/mensile separata e le finestre scartate non sono incluse.", "Loaded results only: search returns at most 5 windows per instrument; separate daily/monthly analysis and discarded windows are not included.")],
    ["percentages", label("Percentuali espresse su scala 0–100; rendimenti senza costi o tasse.", "Percentages are on a 0–100 scale; returns exclude costs and taxes.")],
    ["samples", label("Le osservazioni di selezione e curve includono tutti i regimi, anche fuori dai filtri; la verifica comprende solo quelli filtrati.", "Training observations and curves include all regimes, including those outside the filters; validation includes only filtered observations.")],
  ];
  const analysisSheet = createResearchSheetWriter(workbook, label("Analisi", "Analysis"), ["campo", "valore"]);
  for (const [campo, valore] of parameters) analysisSheet.add({ campo, valore });

  const reportMap = new Map(reports.map((report) => [report.ticker, report]));
  const failureMap = new Map(failures.map((failure) => [failure.ticker, failure.message]));
  const instruments = progress.tickers.map((ticker) => {
    const report = reportMap.get(ticker);
    const failure = failureMap.get(ticker);
    return flatten({
      ticker,
      reference: ["SHV", "BIL"].includes(ticker),
      categories: categories[ticker] || "",
      status: report ? (report.resultCount ? "ok" : "no_results") : failure ? "error" : "not_completed",
      error: failure ?? null,
      ...report,
    });
  });
  const instrumentsSheet = createResearchSheetWriter(workbook, label("Strumenti", "Instruments"), columnsFor(instruments, ["ticker", "reference", "categories", "status", "error"]));
  for (const record of instruments) instrumentsSheet.add(record);

  const windowRecords = rows.map((row) => flatten(row, "", {}, new Set(["periods", "observations", "holdout.observations"])));
  const windowSheet = createResearchSheetWriter(workbook, label("Finestre", "Windows"), columnsFor(windowRecords, ["ticker", "name", "reference", "startDate", "endDate"]));
  for (const record of windowRecords) windowSheet.add(record);

  const periodRecords = rows.flatMap((row) => Object.entries(row.periods).map(([years, stats]) => flatten({
    ticker: row.ticker, reference: row.reference, startDate: row.startDate, endDate: row.endDate, years: Number(years), ...stats,
  })));
  const periodSheet = createResearchSheetWriter(workbook, label("Orizzonti", "Horizons"), columnsFor(periodRecords, ["ticker", "reference", "startDate", "endDate", "years"]));
  for (const record of periodRecords) periodSheet.add(record);

  const observations = createResearchSheetWriter(workbook, label("Osservazioni", "Observations"), [
    "ticker", "reference", "startDate", "endDate", "sample", "year", "entryDate", "exitDate", "returnPct", "regime", "priorReturn", "trend",
  ]);
  const paths = createResearchSheetWriter(workbook, label("Curve", "Paths"), [
    "ticker", "reference", "startDate", "endDate", "year", "day", "returnPct",
  ]);
  for (const row of rows) {
    const identity = { ticker: row.ticker, reference: row.reference, startDate: row.startDate, endDate: row.endDate };
    for (const [sample, records] of [["selection", row.observations], ["validation", row.holdout.observations]]) {
      for (const record of records) {
        const { path, ...data } = record;
        observations.add({ ...identity, sample, ...data });
        for (const point of path || []) paths.add({ ...identity, year: record.year, ...point });
      }
    }
  }
  return workbook;
}
