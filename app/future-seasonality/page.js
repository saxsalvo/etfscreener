"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_FAMOUS_ETF_TICKERS, getTickerCategories } from "../../lib/etfs";
import { categoryLabel } from "../../lib/category-labels";
import { buildResearchTimeline, compareResearchCandidates } from "../../lib/seasonality-research";
import { researchAdmissionReason, researchNotice, researchTheme } from "../../lib/seasonality-notices";
import Navigation from "../navigation.js";
import LoadingIndicator from "../loading-indicator.js";

const I18N = {
  it: {
    back: "Torna allo screener",
    title: "ETF con stagionalità futura",
    subtitle: "Elenco dei fondi con una finestra stagionale favorevole in corso o imminente.",
    loading: "Caricamento in corso...",
    found: (n, avg) => `Trovati ${n} ETF · media success rate ${avg}%`,
    openDetails: "Apri dettaglio",
    noRows: "Nessun ETF con stagionalità futura rilevata.",
    ticker: "Ticker",
    name: "Nome ETF",
    window: "Finestra futura",
    duration: "Durata",
    success: "Successo min",
    avgWindowRef: "Rendimento medio finestra (10a/15a/20a)",
    details: "Dettagli",
    loadingDetails: "Caricamento dettagli stagionali...",
    modalFallback: "stagionalità",
    modalHint: "Finestre attive e distribuzione dei rendimenti giornalieri e mensili; non sono previsioni.",
    close: "Chiudi",
    seasonalWindows: "Finestre attive",
    allDays: "Tutti i giorni",
    months: "Mesi",
    noWindow: "Nessuna finestra disponibile.",
    from: "dal",
    to: "al",
    avg: "Media",
    median: "Mediana",
    rate: "Success rate",
    samples: "Campioni",
    best: "Migliore",
    worst: "Peggiore",
    month: "Mese",
    count: "N",
    years: "anni",
    days: "gg",
    monthsList: ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"],
  },
  en: {
    back: "Back to screener",
    title: "ETFs with future seasonality",
    subtitle: "Funds with an active or upcoming favorable seasonal window.",
    loading: "Loading...",
    found: (n, avg) => `Found ${n} ETFs · average success rate ${avg}%`,
    openDetails: "Open details",
    noRows: "No ETFs with detected future seasonality.",
    ticker: "Ticker",
    name: "ETF name",
    window: "Future window",
    duration: "Duration",
    success: "Min success",
    avgWindowRef: "Average window return (10y/15y/20y)",
    details: "Details",
    loadingDetails: "Loading seasonality details...",
    modalFallback: "Seasonality",
    modalHint: "Active windows and historical daily and monthly returns; these are not forecasts.",
    close: "Close",
    seasonalWindows: "Active windows",
    allDays: "All days",
    months: "Months",
    noWindow: "No seasonal windows available.",
    from: "from",
    to: "to",
    avg: "Average",
    median: "Median",
    rate: "Success rate",
    samples: "Samples",
    best: "Best",
    worst: "Worst",
    month: "Month",
    count: "N",
    years: "years",
    days: "d",
    monthsList: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  },
};

const pct = (v) =>
  v == null || !Number.isFinite(Number(v))
    ? "-"
    : `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`;

const cls = (v) =>
  v == null ? "muted" : Number(v) > 0 ? "positive" : Number(v) < 0 ? "negative" : "muted";

const formatDateKey = (key) => {
  if (!key) return "-";
  const [m, d] = String(key).split("-");
  return m && d ? `${d}/${m}` : key;
};

const GENERIC_CATEGORIES = ["europeUCITS", "extendedEuropeUCITS", "requestedEtfs", "requestedEtfs2", "liquidGlobalEtfs", "extendedOther"];
const researchCategories = (ticker) => getTickerCategories(ticker).filter((category) => !GENERIC_CATEGORIES.includes(category));
const REGISTRATIONS_KEY = "seasonality-registrations-v1";

function failureKind(message) {
  return /(?:\b429\b|rate.limit|too many requests|timeout|timed out|network|fetch failed|ECONNRESET|ENOTFOUND)/i.test(message)
    ? "temporary" : "unverified";
}

export default function FutureSeasonalityPage() {
  const [lang, setLang] = useState("it");
  const [rows, setRows] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [watchlist, setWatchlist] = useState([]);
  const [screenerTickers, setScreenerTickers] = useState([]);
  const [scope, setScope] = useState("watchlist");
  const [custom, setCustom] = useState("");
  const [mode, setMode] = useState("search");
  const [start, setStart] = useState(() => futureDate(1));
  const [end, setEnd] = useState(() => futureDate(31));
  const [regime, setRegime] = useState("all");
  const [trend, setTrend] = useState("all");
  const [coverage, setCoverage] = useState("80");
  const [minSuccess, setMinSuccess] = useState("60");
  const [minAverage, setMinAverage] = useState("");
  const [splitYear, setSplitYear] = useState("2015");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [progress, setProgress] = useState(null);
  const [reports, setReports] = useState([]);
  const [failures, setFailures] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [priceWarnings, setPriceWarnings] = useState([]);
  const [insufficient, setInsufficient] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [retryNotice, setRetryNotice] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [registrationsLoaded, setRegistrationsLoaded] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const abortRef = useRef(null);
  const t = I18N[lang];
  const text = (italian, english) => lang === "it" ? italian : english;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ui-lang");
      if (saved === "it" || saved === "en") setLang(saved);
      const local = localStorage.getItem("etf_watchlist_v1");
      const cookie = document.cookie.split("; ").find((item) => item.startsWith("etf_watchlist="));
      const stored = local != null ? JSON.parse(local) : cookie ? JSON.parse(decodeURIComponent(cookie.slice("etf_watchlist=".length))) : [];
      if (!Array.isArray(stored) || stored.some((ticker) => typeof ticker !== "string")) throw new Error("Watchlist non valida");
      const missing = stored.filter((ticker) => !ALL_FAMOUS_ETF_TICKERS.includes(ticker));
      if (missing.length) setError(`Ticker watchlist fuori catalogo: ${missing.join(", ")}`);
      setWatchlist([...new Set(stored.filter((ticker) => ALL_FAMOUS_ETF_TICKERS.includes(ticker)))]);
    } catch (e) {
      setError(`Watchlist: ${e.message}`);
    }
    try {
      const saved = localStorage.getItem(REGISTRATIONS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item.ticker !== "string" || typeof item.startDate !== "string" || typeof item.endDate !== "string" || typeof item.registeredAt !== "string")) throw new Error("Registrazioni non valide");
        setRegistrations(parsed);
      }
      setRegistrationsLoaded(true);
    } catch (e) {
      setRegistrationError(`${text("Impossibile leggere le registrazioni", "Unable to read registrations")}: ${e.message}`);
    }
    const params = new URLSearchParams(window.location.search);
    const ticker = params.get("ticker");
    if (ticker) {
      setScope("custom");
      setCustom(ticker.toUpperCase());
      setMode("exact");
    } else if (params.get("scope") === "screener") {
      try {
        const selected = JSON.parse(sessionStorage.getItem("etf_seasonality_filtered") || "[]");
        if (!Array.isArray(selected) || selected.some((item) => typeof item !== "string" || !ALL_FAMOUS_ETF_TICKERS.includes(item))) throw new Error("Selezione non valida");
        setScreenerTickers([...new Set(selected)]);
        setScope("screener");
      } catch (e) {
        setError(`Selezione screener: ${e.message}`);
      }
    }
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = lang;
  }, [lang]);

  async function startAnalysis(event) {
    event.preventDefault();
    const tickers = scope === "catalog" ? ALL_FAMOUS_ETF_TICKERS : scope === "watchlist" ? watchlist : scope === "screener" ? screenerTickers :
      [...new Set(custom.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    const invalid = tickers.filter((ticker) => !ALL_FAMOUS_ETF_TICKERS.includes(ticker));
    const first = Date.parse(`${start}T00:00:00Z`);
    const last = Date.parse(`${end}T00:00:00Z`);
    if (!tickers.length || invalid.length) {
      setError(invalid.length ? `${text("Ticker fuori catalogo", "Tickers not in catalog")}: ${invalid.join(", ")}` : text("Seleziona almeno un ticker; la watchlist potrebbe essere vuota.", "Select at least one ticker; the watchlist may be empty."));
      return;
    }
    if (!Number.isFinite(first) || !Number.isFinite(last) || start <= futureDate(0) || last <= first || end > futureDate(366) || (mode === "search" && (last - first > 93 * 86400000 || last - first < 5 * 86400000)) ||
        coverage === "" || Number(coverage) < 50 || Number(coverage) > 100 || minSuccess === "" || Number(minSuccess) < 0 || Number(minSuccess) > 100 || (minAverage !== "" && !Number.isFinite(Number(minAverage))) ||
        splitYear === "" || !Number.isInteger(Number(splitYear)) || Number(splitYear) < 1970 || Number(splitYear) >= Number(futureDate(0).slice(0, 4))) {
      setError(text("Controlla date e soglie: date future entro un anno; ricerca tra 5 e 93 giorni; copertura 50–100%; successo 0–100%; rendimento medio numerico; anno di separazione tra 1970 e l'anno scorso.", "Check dates and thresholds: future dates within one year; search range 5–93 days; coverage 50–100%; success 0–100%; numeric average return; split year between 1970 and last year."));
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setRows([]);
    setReports([]);
    setFailures([]);
    setWarnings([]);
    setPriceWarnings([]);
    setInsufficient(0);
    setPage(1);
    setError("");
    setExportError("");
    setRetryNotice("");
    setProgress({ done: 0, total: tickers.length, tickers, scope, startedAt: new Date().toISOString(), cancelled: false, mode, start, end, regime, trend, coverage, minSuccess, minAverage, splitYear });
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(3, tickers.length) }, async () => {
      while (cursor < tickers.length && !controller.signal.aborted) {
        const ticker = tickers[cursor++];
        try {
          const reference = ["SHV", "BIL"].includes(ticker);
          const query = new URLSearchParams({ ticker, start, end, mode: reference ? "exact" : mode, regime, trend, coverage, minSuccess, splitYear });
          if (minAverage !== "" && !reference) query.set("minAverage", minAverage);
          const response = await fetch(`/api/seasonality-research?${query}`, { signal: controller.signal, cache: "no-store" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
          if (!Array.isArray(data.results)) throw new Error("Risultati API non validi");
          const { results, ...metadata } = data;
          if (data.benchmarkError) setWarnings((current) => [...current, `${ticker}: ${data.benchmarkError}`]);
          if (data.missingAdjusted || data.missingBenchmarkAdjusted) setPriceWarnings((current) => [...current, `${ticker}: ETF ${data.missingAdjusted}, SPY ${data.missingBenchmarkAdjusted}`]);
          if (!reference && mode === "search" && !data.eligibleWindows) setInsufficient((current) => current + 1);
          setRows((current) => [...current, ...results.map((result) => ({ ticker, reference, name: data.name, ...result, qualifyingWindows: data.qualifyingWindows, firstPriceDate: data.firstPriceDate, lastPriceDate: data.lastPriceDate, fetchedAt: data.fetchedAt }))]);
          setReports((current) => [...current, { ...metadata, ticker, resultCount: results.length }]);
        } catch (e) {
          if (e.name !== "AbortError") {
            const message = e.message || String(e);
            setFailures((current) => [...current, { ticker, message, kind: failureKind(message) }]);
          }
        } finally {
          if (!controller.signal.aborted) setProgress((current) => ({ ...current, done: current.done + 1 }));
        }
      }
    }));
    setProgress((current) => ({ ...current, cancelled: controller.signal.aborted, finishedAt: new Date().toISOString() }));
    setRunning(false);
    if (abortRef.current === controller) abortRef.current = null;
  }

  function prepareRetry() {
    setScope("custom");
    setCustom(failures.map((failure) => failure.ticker).join(", "));
    setMode(progress.mode);
    setStart(progress.start);
    setEnd(progress.end);
    setRegime(progress.regime);
    setTrend(progress.trend);
    setCoverage(progress.coverage);
    setMinSuccess(progress.minSuccess);
    setMinAverage(progress.minAverage);
    setSplitYear(progress.splitYear);
    setRetryNotice(text("Ticker con errori e criteri precedenti caricati nel modulo. Avviare una nuova analisi sostituirà i risultati attuali.", "Failed tickers and previous criteria loaded into the form. Starting a new analysis will replace the current results."));
  }

  function registerSelection(item) {
    if (!registrationsLoaded) {
      setRegistrationError(text("Registrazioni non caricate: salvataggio bloccato per non sovrascrivere i dati.", "Registrations not loaded: saving is blocked to avoid overwriting data."));
      return;
    }
    const now = new Date();
    if (item.startDate <= now.toISOString().slice(0, 10)) {
      setRegistrationError(text("La registrazione è possibile solo prima dell'inizio della finestra.", "Registration is only possible before the window begins."));
      return;
    }
    const snapshot = {
      ticker: item.ticker, startDate: item.startDate, endDate: item.endDate,
      zoneStart: item.zoneStart, zoneEnd: item.zoneEnd, registeredAt: now.toISOString(),
      parameters: { mode: progress.mode, scope: progress.scope, tickers: progress.tickers, start: progress.start, end: progress.end, splitYear: progress.splitYear, regime: progress.regime, trend: progress.trend, coverage: progress.coverage, minSuccess: progress.minSuccess, minAverage: progress.minAverage },
      comparison: { ...item.comparison, observations: undefined }, admission: item.admission, stability: item.stability,
    };
    const next = [...registrations, snapshot];
    try {
      localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(next));
      setRegistrations(next);
      setRegistrationError("");
    } catch (e) {
      setRegistrationError(`${text("Impossibile salvare la registrazione", "Unable to save registration")}: ${e.message}`);
    }
  }

  async function exportExcel() {
    setExporting(true);
    setExportError("");
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const { buildResearchWorkbook } = await import("../../lib/seasonality-export");
      const categories = Object.fromEntries(progress.tickers.map((ticker) => [ticker, researchCategories(ticker).map((category) => categoryLabel(category, lang)).join(" · ")]));
      const buffer = await buildResearchWorkbook({ progress, reports, failures, rows, lang, categories });
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = `stagionalita-${progress.start}-${progress.end}${progress.cancelled ? "-parziale" : ""}.xlsx`;
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setExportError(`${text("Esportazione Excel non riuscita", "Excel export failed")}: ${e.message || String(e)}`);
    } finally {
      setExporting(false);
    }
  }

  async function openTicker(ticker) {
    setModalLoading(true);
    try {
      const res = await fetch(`/api/seasonality?ticker=${encodeURIComponent(ticker)}&windows=10,15,20`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setModal(data);
    } catch (e) {
      setModal({ ticker, error: e.message || String(e) });
    } finally {
      setModalLoading(false);
    }
  }

  const rankedRows = useMemo(() => rows.filter((item) => !item.reference), [rows]);
  const referenceRows = useMemo(() => rows.filter((item) => item.reference), [rows]);
  const sortedRows = useMemo(() => rankedRows.filter((item) => item.admission.eligible).sort(compareResearchCandidates), [rankedRows]);
  const rejectedRows = useMemo(() => rankedRows.filter((item) => !item.admission.eligible), [rankedRows]);
  const metadataWarnings = useMemo(() => reports.filter((report) => report.metadataError || report.fx?.error), [reports]);
  const groups = useMemo(() => {
    const list = [];
    const themes = new Map();
    for (const item of sortedRows) {
      const theme = researchTheme(item.ticker);
      if (theme && themes.has(theme)) themes.get(theme).items.push(item);
      else {
        const group = { theme, items: [item] };
        list.push(group);
        if (theme) themes.set(theme, group);
      }
    }
    return list;
  }, [sortedRows]);
  const best = sortedRows[0];
  const pageCount = pageSize ? Math.max(1, Math.ceil(groups.length / pageSize)) : 1;
  const pageRows = pageSize ? groups.slice((page - 1) * pageSize, page * pageSize) : groups;

  return (
    <main className="page">
      <Navigation lang={lang} active="seasonality" />
      <h1 className="title">{text("Laboratorio stagionalità", "Seasonality lab")}</h1>
      <p className="subtitle">{text("Confronta le finestre future con periodi ordinari e controlla la solidità dei risultati.", "Compare future windows with ordinary periods and check the robustness of results.")}</p>
      <form className="seasonResearchForm" onSubmit={startAnalysis}>
        <label>{text("Analisi", "Analysis")}<select value={mode} onChange={(e) => setMode(e.target.value)} disabled={running}><option value="search">{text("Cerca finestre future", "Find future windows")}</option><option value="exact">{text("Periodo esatto", "Exact period")}</option></select></label>
        <label>{text("Universo", "Universe")}<select value={scope} onChange={(e) => setScope(e.target.value)} disabled={running}><option value="watchlist">Watchlist ({watchlist.length})</option>{(screenerTickers.length > 0 || scope === "screener") && <option value="screener">{text("Filtrati nello screener", "Screener selection")} ({screenerTickers.length})</option>}<option value="custom">{text("Ticker scelti", "Selected tickers")}</option><option value="catalog">{text(`Intero catalogo (${ALL_FAMOUS_ETF_TICKERS.length})`, `Entire catalog (${ALL_FAMOUS_ETF_TICKERS.length})`)}</option></select></label>
        {scope === "custom" && <label>{text("Ticker separati da virgola", "Comma-separated tickers")}<input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="SPY, QQQ" disabled={running} /></label>}
        <label>{text("Dal", "From")}<input type="date" value={start} onChange={(e) => setStart(e.target.value)} disabled={running} required /></label>
        <label>{text("Al", "To")}<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} disabled={running} required /></label>
        <label>{text("Regime storico", "Historical regime")}<select value={regime} onChange={(e) => setRegime(e.target.value)} disabled={running}><option value="all">{text("Tutti", "All")}</option><option value="bull">Bull</option><option value="bear">Bear</option></select></label>
        <label>{text("Trend ETF precedente", "Prior ETF trend")}<select value={trend} onChange={(e) => setTrend(e.target.value)} disabled={running}><option value="all">{text("Tutti", "All")}</option><option value="up">{text("Positivo", "Positive")}</option><option value="down">{text("Nullo o negativo", "Flat or negative")}</option></select></label>
        <label>{text("Copertura minima (%)", "Minimum coverage (%)")}<input type="number" min="50" max="100" step="1" value={coverage} onChange={(e) => setCoverage(e.target.value)} disabled={running} required /></label>
        {mode === "search" && <label>{text("Successo minimo (%)", "Minimum success (%)")}<input type="number" min="0" max="100" step="1" value={minSuccess} onChange={(e) => setMinSuccess(e.target.value)} disabled={running} required /></label>}
        <label>{text("Rendimento medio minimo (%)", "Minimum average return (%)")}<input type="number" step="any" value={minAverage} onChange={(e) => setMinAverage(e.target.value)} placeholder={text("Nessuna soglia", "No threshold")} disabled={running} /></label>
        <label>{text("Selezione fino all'anno", "Selection through year")}<input type="number" min="1970" max={Number(futureDate(0).slice(0, 4)) - 1} step="1" value={splitYear} onChange={(e) => setSplitYear(e.target.value)} disabled={running} required /></label>
        <div className="actions"><button type="submit" className="button primary" disabled={running || exporting}>{text("Avvia analisi", "Start analysis")}</button>{running && <button type="button" className="button" onClick={() => abortRef.current?.abort()}>{text("Interrompi", "Cancel")}</button>}</div>
      </form>
      <p className="hint">{text("Scelta fino all'anno indicato; confronto nei 5 anni successivi e controllo esplorativo nei 5 anni ancora successivi. Le finestre sono attribuite all'anno di uscita. Il controllo già osservato non è indipendente. Prezzi rettificati, senza costi o tasse; non è una previsione.", "Selection through the chosen year; comparison in the next 5 years and exploratory check in the following 5 years. Windows are assigned to their exit year. A previously observed check is not independent. Adjusted prices exclude costs and taxes; this is not a forecast.")}</p>
      <details className="seasonMethod"><summary>{text("Metodologia e limiti", "Methodology and limitations")}</summary>
      <p className="hint">{text("Ricerca: intervallo massimo 93 giorni, durate da 5 a 60 giorni a passi di 5. Tutte le candidate che superano i filtri iniziali sono valutate; finestre sovrapposte o consecutive formano una zona rappresentata dalla migliore. Periodo esatto: usa entrambe le date selezionate.", "Search: up to 93 days, with durations of 5–60 days in 5-day steps. All candidates passing initial filters are evaluated; overlapping or consecutive windows form a zone represented by its best window. Exact period uses both selected dates.")}</p>
      <p className="hint">{text("La copertura confronta gli anni osservati con quelli richiesti; servono anche almeno 5 campioni nel regime scelto. Il punteggio è il successo minimo tra i soli orizzonti sufficienti: ETF con storici diversi non sono direttamente comparabili.", "Coverage compares observed and requested years; at least 5 samples in the selected regime are also required. The score is the minimum win rate across sufficient horizons only: ETFs with different histories are not directly comparable.")}</p>
      <p className="hint">{text("Rendimento medio minimo facoltativo: la media della finestra, non annualizzata, deve raggiungere la soglia in tutti gli orizzonti sufficienti (10, 15, 20 o 30 anni), dopo i filtri regime e trend. Senza orizzonti sufficienti la finestra è esclusa; lascia vuoto per non filtrare.", "Optional minimum average return: the non-annualized window average must meet the threshold in every sufficient horizon (10, 15, 20 or 30 years), after the regime and trend filters. Windows without a sufficient horizon are excluded; leave blank to disable the filter.")}</p>
      <p className="seasonResearchNotice">{text("Classifica: confronto completo con almeno 5 casi, successo ≥60%, mediana positiva, vantaggio positivo su periodi ordinari e stabilità iniziale ≥70% su almeno 24 varianti. Ordine: vantaggio e poi perdita peggiore nel confronto. Anche 5 casi sono molto pochi; la classifica usa il confronto e non è una verifica indipendente.", "Ranking: complete comparison with at least 5 cases, ≥60% wins, positive median, positive advantage over ordinary periods and initial stability ≥70% across at least 24 variants. Sorted by advantage, then worst comparison return. Even 5 cases are very few; ranking uses the comparison and is not an independent test.")}</p>
      <p className="hint">{text("Trend ETF: rendimento dalla chiusura di 20 sedute prima alla chiusura di ingresso; se mancano dati sufficienti il trend è sconosciuto. Il filtro si combina con il regime SPY e richiede almeno 5 campioni. La chiusura di ingresso è nota solo a fine seduta.", "ETF trend: return from the close 20 sessions earlier to the entry close; insufficient history means unknown trend. The filter combines with the SPY regime and requires at least 5 samples. The entry close is only known at the end of the session.")}</p>
      <p className="seasonResearchNotice">{text("Dati Yahoo: solo chiusure rettificate per ETF e SPY; quotazioni rettificate mancanti escluse senza sostituirle con chiusure ordinarie. Non sono inclusi costi o tasse. Bull/bear: SPY sopra/sotto SMA200 alla prima seduta della finestra, non classificazione dell'intero anno. Benchmark mancante = regime sconosciuto. Non è una previsione né consulenza.", "Yahoo data: adjusted closes only for ETF and SPY; missing adjusted quotes are excluded, never replaced with ordinary closes. Costs and taxes are excluded. Bull/bear: SPY above/below SMA200 at the first session, not a full-year classification. Missing benchmark means unknown regime. This is neither a forecast nor advice.")}</p>
      </details>
      {scope === "catalog" && <p className="hint">{text("Il catalogo completo richiede molte richieste Yahoo e può impiegare tempo o incontrare limiti. Interrompi arresta l'invio di nuove richieste; quelle già avviate possono continuare sul server.", "Scanning the full catalog sends many Yahoo requests and may take time or hit rate limits. Cancel stops new requests; those already started may continue on the server.")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {retryNotice && <p role="status">{retryNotice}</p>}
      <RegisteredSelections registrations={registrations} error={registrationError} lang={lang} />
      {running && <LoadingIndicator>{text("Analisi stagionale in corso", "Seasonality analysis in progress")}</LoadingIndicator>}
      {progress && <p role="status">{text("Elaborati", "Processed")} {progress.done}/{progress.total} · {text("errori", "errors")}: {failures.length}{progress.mode === "search" ? ` · ${text("storico/filtri insufficienti", "insufficient history/filters")}: ${insufficient}` : ""}{progress.cancelled ? ` · ${text("interrotto", "cancelled")}` : ""}<br />{progress.mode === "search" ? text("Ricerca", "Search") : text("Periodo esatto", "Exact period")}: {progress.start} → {progress.end} · {text("selezione fino al", "selection through")} {progress.splitYear} · {text("regime", "regime")}: {progress.regime} · trend: {progress.trend} · {text("copertura", "coverage")}: {progress.coverage}%{progress.mode === "search" ? ` · ${text("successo minimo", "minimum win rate")}: ${progress.minSuccess}%` : ""}{progress.minAverage !== "" ? ` · ${text("rendimento medio minimo", "minimum average return")}: ${progress.minAverage}%` : ""}</p>}
      {progress && <div className="actions"><button type="button" className="button" onClick={exportExcel} disabled={running || exporting}>{exporting ? text("Preparazione Excel…", "Preparing Excel…") : text("Esporta Excel", "Export Excel")}</button></div>}
      {progress && <p className="hint">{text("Excel include tutte le zone rappresentative caricate, anche fuori pagina, e la qualità dei dati. Le altre candidate non sono esportate. Un'analisi interrotta è parziale.", "Excel includes all loaded representative zones, including those outside the current page, and data quality. Other candidates are not exported. A cancelled analysis is partial.")}</p>}
      {exportError && <p className="error" role="alert">{exportError}</p>}
      {failures.length > 0 && <details><summary>{text("Mostra errori dei ticker", "Show ticker errors")} ({failures.length})</summary><p className="hint">{text("Un errore Yahoo non prova che il ticker non esista. Gli errori temporanei sono da ritentare.", "A Yahoo error does not prove a ticker does not exist. Retry temporary failures.")}</p><button type="button" className="button small" onClick={prepareRetry} disabled={running || exporting}>{text("Prepara nuovo tentativo", "Prepare retry")}</button><ul>{failures.map((item) => <li key={item.ticker}>{item.ticker} · {item.kind === "temporary" ? text("temporaneo: ritentare", "temporary: retry") : text("causa non verificata", "unverified cause")}: {item.message}</li>)}</ul></details>}
      {warnings.length > 0 && <details><summary className="error">{text("Benchmark SPY non disponibile", "SPY benchmark unavailable")} ({warnings.length})</summary><ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
      {priceWarnings.length > 0 && <details><summary className="error">{text("Quotazioni senza chiusura rettificata escluse", "Quotes without adjusted close excluded")} ({priceWarnings.length})</summary><ul>{priceWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
      {metadataWarnings.length > 0 && <details><summary className="error">{text("Metadati o cambio non disponibili", "Metadata or exchange rate unavailable")} ({metadataWarnings.length})</summary><ul>{metadataWarnings.map((report) => <li key={report.ticker}>{report.ticker}: {[report.metadataError, report.fx?.error].filter(Boolean).join("; ")}</li>)}</ul></details>}
      {!running && best && <ResearchOverview item={best} lang={lang} splitYear={progress.splitYear} mode={progress.mode} />}
      {!running && sortedRows.length > 0 && <ResearchTimeline rows={sortedRows} start={progress.start} end={progress.end} lang={lang} />}
      {referenceRows.length > 0 && <section className="seasonOverview"><h2>{text("Liquidità · fuori classifica", "Cash equivalents · outside ranking")}</h2><p className="hint">{text("SHV e BIL sono riferimenti su titoli di Stato a breve, non segnali stagionali; prezzo e distribuzioni possono distorcere il confronto. Mostrato il periodo completo, senza le soglie di ricerca.", "SHV and BIL are short-term Treasury references, not seasonal signals; prices and distributions can distort comparisons. The full period is shown without search thresholds.")}</p>{referenceRows.map((item) => <p key={item.ticker}><strong>{item.ticker}</strong> · {item.startDate} → {item.endDate} · {text("media 10 anni", "10-year average")}: {pct(item.periods[10].average)} · N {item.periods[10].samples} {item.periods[10].sufficient ? "" : text("(storico insufficiente)", "(insufficient history)")}</p>)}</section>}
      <div className="seasonResultsHead"><h2>{text("Zone in classifica", "Ranked zones")} ({sortedRows.length})</h2></div>
      <p className="hint">{text("Ordine per vantaggio nel confronto, poi perdita peggiore. I gruppi tematici sono ordinati secondo la loro migliore zona e non dimostrano correlazione.", "Sorted by comparison advantage, then worst return. Theme groups are ordered by their best zone and do not establish correlation.")}</p>
      {!running && progress && !progress.cancelled && !sortedRows.length && <p>{text("Nessuna zona supera tutte le soglie. Controlla anche le zone escluse e gli errori.", "No zone meets all thresholds. Check excluded zones and errors too.")}</p>}
      {groups.length > 0 && <ResearchPagination lang={lang} unit={text("Gruppi per pagina", "Groups per page")} page={page} pageSize={pageSize} pageCount={pageCount} total={groups.length} shown={pageRows.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />}
      <div className={pageSize === 0 && pageRows.length > 0 ? "seasonResearchScroll" : undefined} tabIndex={pageSize === 0 && pageRows.length > 0 ? 0 : undefined} role={pageSize === 0 && pageRows.length > 0 ? "region" : undefined} aria-label={pageSize === 0 && pageRows.length > 0 ? text("Tutti i risultati dettagliati", "All detailed results") : undefined}>
        {pageRows.map((group) => group.theme && group.items.length > 1
          ? <details className="seasonOverview" key={group.theme}><summary><strong>{group.theme === "health" ? text("Salute, biotech e farmaceutici", "Health, biotech and pharmaceuticals") : text("Oro fisico", "Physical gold")}</strong> · {group.items.length} {text("zone", "zones")} · {text("migliore", "best")}: {group.items[0].ticker} ({group.items[0].admission.advantage.toFixed(1)} pp)</summary><p className="hint">{text("Raggruppamento tematico indicativo: statistiche individuali, non un portafoglio aggregato.", "Indicative theme group: individual statistics, not an aggregated portfolio.")}</p>{group.items.map((item) => <ResearchResult key={`${item.ticker}-${item.zoneStart}`} item={item} lang={lang} onHistory={() => openTicker(item.ticker)} onRegister={() => registerSelection(item)} />)}</details>
          : <ResearchResult key={`${group.items[0].ticker}-${group.items[0].zoneStart}`} item={group.items[0]} lang={lang} onHistory={() => openTicker(group.items[0].ticker)} onRegister={() => registerSelection(group.items[0])} />)}
      </div>
      {pageCount > 1 && <ResearchPagination lang={lang} unit={text("Gruppi per pagina", "Groups per page")} page={page} pageSize={pageSize} pageCount={pageCount} total={groups.length} shown={pageRows.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />}
      {rejectedRows.length > 0 && <details className="seasonOverview"><summary>{text("Zone escluse dalla classifica", "Zones excluded from ranking")} ({rejectedRows.length})</summary>{rejectedRows.map((item) => {
        const notice = researchNotice(item.ticker, lang);
        return <details key={`${item.ticker}-${item.zoneStart}`}><summary><strong className={`seasonRating ${item.rating}`}>● {item.ticker}</strong> · {item.zoneStart} → {item.zoneEnd}: {item.admission.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; ")}</summary>
          <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate} · {text("confronto", "comparison")} {item.comparison.firstYear}–{item.comparison.lastYear}: {item.comparison.successRate == null ? "–" : `${item.comparison.successRate.toFixed(1)}%`} · N {item.comparison.samples} · {text("mediana", "median")} {pct(item.comparison.median)} · {text("peggiore", "worst")} {pct(item.comparison.worst)} · {text("vantaggio", "advantage")} {item.admission.advantage == null ? "–" : `${item.admission.advantage.toFixed(1)} pp`} · {text("stabilità", "stability")} {item.stability.stable}/{item.stability.valid}.</p>
          {notice && <p className="seasonResearchNotice">{notice.text} <a href={notice.source} target="_blank" rel="noreferrer">{text("Fonte", "Source")}</a></p>}
        </details>;
      })}</details>}
      {modalLoading && (
        <div className="modalBackdrop">
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="loadingBox">{t.loadingDetails}</div>
          </div>
        </div>
      )}
      {modal && !modalLoading && <FutureSeasonalityModal data={modal} onClose={() => setModal(null)} lang={lang} minSuccess={Number(minSuccess)} />}
    </main>
  );
}

function futureDate(offset) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function RegisteredSelections({ registrations, error, lang }) {
  const [results, setResults] = useState({});
  const [downloadError, setDownloadError] = useState("");
  const text = (italian, english) => lang === "it" ? italian : english;

  function download() {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, registrations }, null, 2)], { type: "application/json" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "finestre-registrate.json";
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setDownloadError("");
    } catch (e) {
      setDownloadError(`${text("Export non riuscito", "Export failed")}: ${e.message || String(e)}`);
    }
  }

  async function verify(item, index) {
    setResults((current) => ({ ...current, [index]: { loading: true } }));
    try {
      const params = new URLSearchParams({ ticker: item.ticker, start: item.startDate, end: item.endDate });
      const response = await fetch(`/api/seasonality-registration?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      setResults((current) => ({ ...current, [index]: { data } }));
    } catch (e) {
      setResults((current) => ({ ...current, [index]: { error: e.message || String(e) } }));
    }
  }

  return <details className="dataStatus">
    <summary>{text("Finestre registrate", "Registered windows")} ({registrations.length})</summary>
    <p className="hint">{text("Salvataggio solo in questo browser, modificabile o eliminabile: non prova la data né garantisce un test cieco. Esporta la selezione prima dell'ingresso e conserva una copia esterna. Il risultato futuro usa chiusure rettificate, senza costi o tasse.", "Stored only in this browser and editable or removable: it does not prove the date or guarantee a blind test. Export the selection before entry and keep an external copy. Future results use adjusted closes, excluding costs and taxes.")}</p>
    {(error || downloadError) && <p className="error" role="alert">{error || downloadError}</p>}
    {registrations.length > 0 && <button type="button" className="button small" onClick={download}>{text("Esporta registrazioni JSON", "Export registrations JSON")}</button>}
    <ul>{registrations.map((item, index) => {
      const result = results[index];
      return <li key={`${item.ticker}-${item.registeredAt}-${index}`}><strong>{item.ticker}</strong> · {item.startDate} → {item.endDate} · {text("registrato", "registered")} {item.registeredAt}
        {" "}<button type="button" className="button small" disabled={item.endDate >= futureDate(0) || result?.loading} onClick={() => verify(item, index)}>{result?.loading ? text("Verifica…", "Checking…") : text("Verifica risultato", "Check result")}</button>
        {result?.data && <span> · {result.data.entryDate} → {result.data.exitDate}: <strong>{pct(result.data.returnPct)}</strong> · {text("quotazioni escluse", "excluded quotes")}: {result.data.missingAdjusted}</span>}
        {result?.error && <span className="error" role="alert"> · {result.error}</span>}
      </li>;
    })}</ul>
  </details>;
}

function ResearchOverview({ item, lang, splitYear, mode }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const comparison = item.comparison;
  const weakFinal = item.finalCheck.complete && item.finalCheck.available && (item.finalCheck.successRate < 60 || item.finalCheck.median <= 0);
  return <section className="seasonOverview">
    <h2>{mode === "exact" ? text("Riepilogo del periodo", "Period summary") : text("Prima zona in classifica", "Top ranked zone")} · {item.ticker}</h2>
    <p className="seasonOverviewDates">{item.zoneStart} → {item.zoneEnd}</p>
    <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate}. {text("Date indicative, non sedute garantite; scelta fino al", "Indicative dates, not guaranteed sessions; selection through")} {splitYear}.</p>
    <div className="seasonOverviewGrid">
      <div><strong>{comparison.successRate.toFixed(1)}%</strong><span>{text("successo confronto", "comparison wins")} · N {comparison.samples}</span></div>
      <div><strong>{pct(comparison.median)}</strong><span>{text("mediana confronto", "comparison median")}</span></div>
      <div><strong>{pct(comparison.worst)}</strong><span>{text("peggiore confronto", "worst comparison")}</span></div>
      <div><strong>+{item.admission.advantage.toFixed(1)} pp</strong><span>{text("vantaggio sulla normalità", "advantage over ordinary periods")}</span></div>
      <div><strong>{item.stability.stable}/{item.stability.valid}</strong><span>{text("varianti stabili", "stable variants")}</span></div>
    </div>
    <p><strong className="seasonRating yellow">● {weakFinal ? text("Indicatori misti: controllo esplorativo debole", "Mixed indicators: weak exploratory check") : text("Soglie superate, campione ridotto", "Thresholds met, small sample")}</strong> · {text("Non è una probabilità né un test contro il caso.", "Not a probability or a test against chance.")}</p>
    <p className={weakFinal ? "error" : "hint"}>{text("Controllo esplorativo", "Exploratory check")} {item.finalCheck.firstYear}–{item.finalCheck.lastYear}: {item.finalCheck.complete && item.finalCheck.available ? `${item.finalCheck.successRate.toFixed(1)}% · ${text("mediana", "median")} ${pct(item.finalCheck.median)} · N ${item.finalCheck.samples}` : `${text("incompleto o insufficiente", "incomplete or insufficient")} · N ${item.finalCheck.samples}`}. {text("Non usato nella classifica; non indipendente se già osservato.", "Not used in ranking; not independent if already observed.")}</p>
  </section>;
}

function ResearchPagination({ lang, unit, page, pageSize, pageCount, total, shown, onPage, onSize }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  return <nav className="tablePagination" aria-label={unit}>
    <label>{unit} <select value={pageSize} onChange={(event) => onSize(Number(event.target.value))}>
      <option value="50">50</option><option value="100">100</option><option value="0">{text("Tutte (scorrimento)", "All (scroll)")}</option>
    </select></label>
    <button type="button" className="button small" onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1}>{text("Precedente", "Previous")}</button>
    <span>{text("Pagina", "Page")} {page} / {pageCount} · {shown} / {total}</span>
    <button type="button" className="button small" onClick={() => onPage(Math.min(pageCount, page + 1))} disabled={page >= pageCount}>{text("Successiva", "Next")}</button>
  </nav>;
}

function ResearchTimeline({ rows, start, end, lang }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const day = 86400000;
  const first = Date.parse(`${start}T00:00:00Z`);
  const total = Math.round((Date.parse(`${end}T00:00:00Z`) - first) / day) + 1;
  const dateAt = (offset) => new Date(first + offset * day).toISOString().slice(0, 10);
  const displayDate = (date, short = false) => {
    const [year, month, dayOfMonth] = date.split("-");
    if (lang !== "it") return short ? `${month}/${dayOfMonth}/${year.slice(2)}` : date;
    return `${dayOfMonth}/${month}/${short ? year.slice(2) : year}`;
  };
  const tickCount = Math.min(5, total);
  const ticks = Array.from({ length: tickCount }, (_, index) => Math.round(index * (total - 1) / Math.max(1, tickCount - 1)));
  const tickers = [...new Set(rows.map((item) => item.ticker))].sort();
  const pageCount = pageSize ? Math.max(1, Math.ceil(tickers.length / pageSize)) : 1;
  const pageTickers = pageSize ? tickers.slice((page - 1) * pageSize, page * pageSize) : tickers;
  return <section className="seasonOverview">
    <h2>{lang === "it" ? "Mappa delle finestre" : "Window map"}</h2>
    <p className="hint">{lang === "it" ? "La mappa mostra solo le finestre rappresentative ammesse, non l'intera estensione delle zone. Le date sono indicative, non sedute garantite. L'intensità è il punteggio euristico iniziale, non la nuova classifica né una probabilità." : "The map shows only admitted representative windows, not the full extent of zones. Dates are indicative, not guaranteed sessions. Intensity is the initial heuristic score, not the new ranking or a probability."}</p>
    <ResearchPagination lang={lang} unit={lang === "it" ? "ETF per pagina" : "ETFs per page"} page={page} pageSize={pageSize} pageCount={pageCount} total={tickers.length} shown={pageTickers.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />
    <div className="seasonTimelineAxis"><span aria-hidden="true" /><div className="seasonTimelineDates">{ticks.map((offset, index) => <time className={ticks.length === 5 && (index === 1 || index === 3) ? "seasonTimelineIntermediate" : undefined} style={{ left: `${offset / Math.max(1, total - 1) * 100}%` }} dateTime={dateAt(offset)} key={offset}>{displayDate(dateAt(offset), true)}</time>)}</div></div>
    <div className={pageSize === 0 ? "seasonResearchScroll" : undefined} tabIndex={pageSize === 0 ? 0 : undefined} role={pageSize === 0 ? "region" : undefined} aria-label={pageSize === 0 ? (lang === "it" ? "Mappa di tutti gli ETF" : "Map of all ETFs") : undefined}>
    {pageTickers.map((ticker) => {
      const windows = rows.filter((item) => item.ticker === ticker && item.ranking != null)
        .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
      const { segments, zones } = buildResearchTimeline(windows, start, end);
      const description = zones.map((zone) => `${dateAt(zone.start)}–${dateAt(zone.end - 1)}`).join(", ");
      return <div className="seasonTimelineRow" key={ticker}>
        <strong>{ticker}</strong>
        <div className="seasonTimelineContent">
          <div className="seasonTimelineTrack" role="img" aria-label={`${ticker}: ${description || (lang === "it" ? "storico insufficiente" : "insufficient history")}`}>{segments.map((segment) => <span key={segment.start} style={{ left: `${segment.start / total * 100}%`, width: `${(segment.end - segment.start) / total * 100}%`, opacity: 0.3 + segment.value / 100 * 0.7 }} />)}</div>
          <div className="seasonTimelineInfo">
            <div>{lang === "it" ? "Zone:" : "Zones:"} {zones.length ? zones.map((zone, index) => <span className="seasonTimelineZone" key={zone.start}>{index > 0 && " · "}<time dateTime={dateAt(zone.start)}>{displayDate(dateAt(zone.start))}</time> → <time dateTime={dateAt(zone.end - 1)}>{displayDate(dateAt(zone.end - 1))}</time></span>) : (lang === "it" ? "storico insufficiente" : "insufficient history")}</div>
            {windows.length > 0 && <details className="seasonTimelineDetails"><summary>{windows.length} {lang === "it" ? (windows.length === 1 ? "finestra" : "finestre") : (windows.length === 1 ? "window" : "windows")} · {ticker}</summary><ul>{windows.map((window) => <li key={`${window.startDate}-${window.endDate}`}><time dateTime={window.startDate}>{displayDate(window.startDate)}</time> → <time dateTime={window.endDate}>{displayDate(window.endDate)}</time> · {lang === "it" ? "successo minimo" : "minimum win rate"} {window.score == null ? "–" : `${window.score.toFixed(1)}%`} · {lang === "it" ? "punteggio" : "score"} {window.ranking.toFixed(1)}</li>)}</ul></details>}
          </div>
        </div>
      </div>;
    })}
    </div>
  </section>;
}

function ResearchResult({ item, lang, onHistory, onRegister }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const rate = (value) => value == null ? "–" : `${value.toFixed(1)}%`;
  const categories = researchCategories(item.ticker);
  const notice = researchNotice(item.ticker, lang);
  const weakFinal = item.finalCheck.complete && item.finalCheck.available && (item.finalCheck.successRate < 60 || item.finalCheck.median <= 0);
  const summaries = [
    [text("Scelta", "Selection"), item.selection, text("fino alla separazione", "through cutoff")],
    [text("Confronto", "Comparison"), item.comparison, `${item.comparison.firstYear}–${item.comparison.lastYear}`],
    [text("Tutto lo storico", "All available history"), item.allHistory, `${item.firstPriceDate} → ${item.lastPriceDate}`],
  ];
  return (
    <article className="seasonResult">
      <div className="seasonResultTop"><div><strong>{item.ticker}</strong>{item.name && item.name !== item.ticker ? ` — ${item.name}` : ""} · {text("zona", "zone")} {item.zoneStart} → {item.zoneEnd}</div><strong>+{item.admission.advantage.toFixed(1)} pp</strong></div>
      <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate} · {item.durationDays} {text("giorni", "days")} · {item.zoneWindows} {text("candidate nella zona", "candidates in zone")}, {item.zoneAdmitted} {text("ammesse", "admitted")}. {text("La zona unisce le candidate: le statistiche valgono solo per la finestra rappresentativa.", "The zone merges candidates: statistics apply only to the representative window.")}</p>
      <p><strong className="seasonRating yellow">● {weakFinal ? text("Indicatori misti: controllo esplorativo debole", "Mixed indicators: weak exploratory check") : text("Soglie superate; campione ridotto", "Thresholds met; small sample")}</strong> · {text("stabilità", "stability")} {item.stability.stable}/{item.stability.valid} · {text("peggiore nel confronto", "worst comparison")} {pct(item.comparison.worst)}</p>
      <p className="hint">{text("Categorie indicative del catalogo", "Indicative catalog categories")}: {categories.length ? categories.map((category) => categoryLabel(category, lang)).join(" · ") : text("non disponibili", "unavailable")}</p>
      {notice && <p className="seasonResearchNotice">{notice.text} <a href={notice.source} target="_blank" rel="noreferrer">{text("Fonte", "Source")}</a></p>}
      <div className="seasonPeriodGrid">{summaries.map(([label, stats, period]) => <div key={label}><strong>{label}</strong><small>{period}</small><span>{rate(stats.successRate)} · N {stats.samples}</span><span>{text("Media", "Average")} {pct(stats.average)} · {text("mediana", "median")} {pct(stats.median)}</span><small>{text("Peggiore", "Worst")} {pct(stats.worst)}</small></div>)}</div>
      <p className={weakFinal ? "error" : "hint"}>{text("Controllo esplorativo", "Exploratory check")} {item.finalCheck.firstYear}–{item.finalCheck.lastYear}: {item.finalCheck.complete && item.finalCheck.available ? `${rate(item.finalCheck.successRate)} · ${text("mediana", "median")} ${pct(item.finalCheck.median)} · N ${item.finalCheck.samples}` : `${text("incompleto o insufficiente", "incomplete or insufficient")} · N ${item.finalCheck.samples}`}. {text("Non usato nella classifica; non indipendente se già osservato.", "Not used in ranking; not independent if already observed.")}</p>
      <button type="button" className="button small" onClick={onRegister}>{text("Registra questa finestra", "Register this window")}</button>
      <details><summary>{text("Statistiche e risultati anno per anno", "Statistics and year-by-year results")}</summary>
        <p className="hint">{text("Storico disponibile", "Available history")}: {item.firstPriceDate} → {item.lastPriceDate} · {text("richiesto", "fetched")}: {new Date(item.fetchedAt).toLocaleString(lang)}</p>
        <p className="hint">{text("Periodi ordinari nel confronto", "Ordinary periods in comparison")}: {item.comparisonBaseline.years} {text("anni confrontabili", "matched years")} · N {item.comparisonBaseline.windows} · {text("successo", "win rate")} {rate(item.comparisonBaseline.successRate)}. {text("Contesto attuale", "Current context")}: SPY {item.currentContext.regime || "–"} ({item.currentContext.benchmarkDate || "–"}) · trend ETF {item.currentContext.trend || "–"} ({item.currentContext.priceDate || "–"}) · {text("casi iniziali simili", "similar training cases")} N {item.currentContext.similar.samples}.</p>
        <p className="hint">{text("Le curve e le osservazioni sotto riguardano il campione di scelta, anche fuori dai filtri; il dettaglio dei singoli periodi è nell'Excel.", "The curves and observations below cover the selection sample, including observations outside the filters; individual-period details are in Excel.")}</p>
        <details><summary>{text("Confronto delle curve annuali", "Compare yearly curves")}</summary><p className="hint">{text("Tutti gli anni disponibili, anche fuori dai filtri. Ogni linea parte da 0% alla prima seduta disponibile; asse orizzontale: giorni dalla data iniziale prevista. Le sedute mancanti sono collegate, non stimate.", "All available years, including those outside the filters. Each line starts at 0% on its first available session; horizontal axis: days from the scheduled start. Missing sessions are connected, not estimated.")}</p><ResearchPaths observations={item.observations} duration={item.durationDays} lang={lang} /></details>
        <details><summary>{text("Grafico dei rendimenti annuali", "Chart of yearly returns")}</summary><p className="hint">{text("Tutti i campioni disponibili, inclusi quelli fuori dal regime selezionato. Le barre negative sono a sinistra dello zero.", "All available samples, including those outside the selected regime. Negative bars are to the left of zero.")}</p><YearlyChart observations={item.observations} /></details>
        <div className="tableWrap"><table className="miniTable"><thead><tr><th>{text("Anno iniziale", "Start year")}</th><th>{text("Ingresso", "Entry")}</th><th>{text("Uscita", "Exit")}</th><th>{text("Rendimento", "Return")}</th><th>{text("Regime", "Regime")}</th><th>{text("Trend precedente (20 sedute)", "Prior trend (20 sessions)")}</th></tr></thead><tbody>{item.observations.map((observation) => <tr key={observation.year}><td>{observation.year}</td><td>{observation.entryDate}</td><td>{observation.exitDate}</td><td>{pct(observation.returnPct)}</td><td>{observation.regime || text("sconosciuto", "unknown")}</td><td>{pct(observation.priorReturn)}</td></tr>)}</tbody></table></div>
        <button type="button" className="button small" onClick={onHistory}>{text("Analisi giornaliera e mensile", "Daily and monthly analysis")}</button>
      </details>
    </article>
  );
}

function ResearchPaths({ observations, duration, lang }) {
  const [selectedYear, setSelectedYear] = useState(null);
  const paths = observations.filter((sample) => sample.path?.length);
  if (!paths.length) return <p>{lang === "it" ? "Nessun dato disponibile per il grafico." : "No chart data available."}</p>;
  const values = paths.flatMap((sample) => sample.path.map((point) => point.returnPct));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const padding = Math.max((max - min) * 0.1, 1);
  const low = min - padding;
  const high = max + padding;
  const maxDay = Math.max(duration, ...paths.map((sample) => sample.path.at(-1).day));
  const x = (day) => 55 + day / maxDay * 710;
  const y = (value) => 20 + (high - value) / (high - low) * 260;
  const selected = paths.find((sample) => sample.year === selectedYear);
  const orderedPaths = selected ? [...paths.filter((sample) => sample.year !== selectedYear), selected] : paths;
  return <div className="seasonPaths">
    <p className="hint">{lang === "it" ? "Seleziona un anno per evidenziarne la curva; selezionalo di nuovo per tornare alla vista generale." : "Select a year to highlight its curve; select it again to return to the overview."}</p>
    <p className="seasonPathsActive" aria-live="polite">{selected ? `${lang === "it" ? "In evidenza" : "Highlighted"}: ${selected.year} · ${pct(selected.returnPct)}` : (lang === "it" ? "Tutti gli anni" : "All years")}</p>
    <svg className={selected ? "seasonPathsChart hasSelection" : "seasonPathsChart"} viewBox="0 0 790 320" role="img" aria-label={lang === "it" ? "Rendimenti cumulati delle finestre storiche per anno" : "Cumulative returns for historical windows by year"}>
      {[high, 0, low].map((value) => <g key={value}><line x1="55" x2="765" y1={y(value)} y2={y(value)} stroke="currentColor" opacity="0.25" /><text x="50" y={y(value) + 4} textAnchor="end" fill="currentColor" fontSize="11">{value.toFixed(1)}%</text></g>)}
      {orderedPaths.map((sample) => <polyline key={sample.year} className={sample.year === selectedYear ? "seasonPathLine active" : "seasonPathLine"} points={sample.path.map((point) => `${x(point.day)},${y(point.returnPct)}`).join(" ")} fill="none"><title>{sample.year}: {pct(sample.returnPct)}</title></polyline>)}
      <text x="55" y="302" fill="currentColor" fontSize="11">0</text><text x="765" y="302" textAnchor="end" fill="currentColor" fontSize="11">{maxDay} {lang === "it" ? "giorni" : "days"}</text>
    </svg>
    <div className="seasonPathsLegend" role="group" aria-label={lang === "it" ? "Seleziona anno" : "Select year"}>{paths.map((sample) => <button type="button" key={sample.year} aria-pressed={sample.year === selectedYear} onClick={() => setSelectedYear((year) => year === sample.year ? null : sample.year)}>{sample.year} <span>{pct(sample.returnPct)}</span></button>)}</div>
  </div>;
}

function YearlyChart({ observations }) {
  const maximum = Math.max(1, ...observations.map((sample) => Math.abs(sample.returnPct)));
  return <div className="seasonYearChart">{observations.map((sample) => {
    const width = Math.abs(sample.returnPct) / maximum * 50;
    return <div className="seasonYearRow" key={sample.year}><span>{sample.year}</span><div className="seasonYearTrack"><span className={sample.returnPct >= 0 ? "seasonYearPositive" : "seasonYearNegative"} style={{ left: `${sample.returnPct >= 0 ? 50 : 50 - width}%`, width: `${width}%` }} /></div><span>{pct(sample.returnPct)}</span></div>;
  })}</div>;
}

function FutureSeasonalityModal({ data, onClose, lang, minSuccess }) {
  const [tab, setTab] = useState("windows");
  const [threshold, setThreshold] = useState(minSuccess);
  const t = I18N[lang];

  if (!data) return null;

  const windows = data.windows || [10, 15, 20];
  const seasonalWindows = (data.seasonalWindows || []).filter((row) => row.minSuccessRate >= Number(threshold));
  const intersections = (data.intersections || []).filter((row) => row.minSuccessRate >= Number(threshold));

  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <div>
            <h2>{data.ticker} — {data.name || t.modalFallback}</h2>
            <div className="hint">{t.modalHint}</div>
            <div className="hint">{lang === "it" ? "Motore storico precedente: 10, 15 e 20 anni." : "Previous historical engine: 10, 15 and 20 years."}</div>
            <label>{lang === "it" ? "Successo minimo (%)" : "Minimum success (%)"} <input type="number" min="0" max="100" value={threshold} onChange={(event) => setThreshold(event.target.value)} /></label>
            {data.benchmarkError && <div className="error">SPY: {data.benchmarkError}</div>}
          </div>
          <button className="button" onClick={onClose}>{t.close}</button>
        </div>

        {data.error ? (
          <div className="error">{data.error}</div>
        ) : (
          <>
            <div className="cards">
              {windows.map((w) => (
                <div className="card" key={w}>
                  <div className="cardTitle">{formatDateKey(data.todayKey)} · {w} {t.years}</div>
                  <div className={`cardValue ${cls(data.currentDay?.[w]?.avg)}`}>{pct(data.currentDay?.[w]?.avg)}</div>
                  <div className="muted">{t.rate} {data.currentDay?.[w]?.successRate?.toFixed(1) ?? "-"}% · {data.currentDay?.[w]?.samples || 0} {t.samples}</div>
                </div>
              ))}
            </div>

            <div className="tabs">
              <button className={`tab ${tab === "windows" ? "active" : ""}`} onClick={() => setTab("windows")}>{t.seasonalWindows}</button>
              <button className={`tab ${tab === "intersection" ? "active" : ""}`} onClick={() => setTab("intersection")}>{lang === "it" ? "Giorni comuni" : "Shared days"}</button>
              <button className={`tab ${tab === "daily" ? "active" : ""}`} onClick={() => setTab("daily")}>{t.allDays}</button>
              <button className={`tab ${tab === "monthly" ? "active" : ""}`} onClick={() => setTab("monthly")}>{t.months}</button>
            </div>

            {tab === "windows" && (
              <div className="tableWrap" style={{ maxHeight: "55vh" }}>
                <table className="miniTable">
                  <thead>
                    <tr>
                      <th>{t.window}</th>
                      <th>{t.duration}</th>
                      {windows.flatMap((w) => [<th key={`m-${w}`}>{t.avg} {w}a</th>, <th key={`med-${w}`}>{t.median} {w}a</th>, <th key={`worst-${w}`}>{t.worst} {w}a</th>, <th key={`s-${w}`}>{t.rate} {w}a</th>, <th key={`n-${w}`}>{t.count} {w}a</th>])}
                    </tr>
                  </thead>
                  <tbody>
                    {seasonalWindows.map((r, i) => (
                      <tr key={`${r.startKey}-${r.endKey}-${i}`}>
                        <td className="ticker nowrap">{t.from} {formatDateKey(r.startKey)} {t.to} {formatDateKey(r.endKey)}</td>
                        <td>{r.durationDays} {t.days}</td>
                        {windows.flatMap((w) => [
                          <td key={`m-${w}-${i}`} className={cls(r.byWindow?.[w]?.avg)}>{pct(r.byWindow?.[w]?.avg)}</td>,
                          <td key={`med-${w}-${i}`}>{pct(r.byWindow?.[w]?.median)}</td>,
                          <td key={`worst-${w}-${i}`}>{pct(r.byWindow?.[w]?.worst)} ({r.byWindow?.[w]?.worstYear ?? "-"})</td>,
                          <td key={`s-${w}-${i}`}>{r.byWindow?.[w]?.successRate?.toFixed(1) ?? "-"}%</td>,
                          <td key={`n-${w}-${i}`}>{r.byWindow?.[w]?.samples || 0}</td>,
                        ])}
                      </tr>
                    ))}
                    {!seasonalWindows.length && <tr><td colSpan={windows.length * 5 + 2} className="loadingBox">{t.noWindow}</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "intersection" && <div className="tableWrap"><table className="miniTable"><thead><tr><th>Date DD/MM</th>{windows.flatMap((w) => [<th key={`avg${w}`}>{t.avg} {w}a</th>, <th key={`rate${w}`}>{t.rate} {w}a</th>, <th key={`count${w}`}>N {w}a</th>])}</tr></thead><tbody>{intersections.map((row) => <tr key={row.dateKey}><td>{formatDateKey(row.dateKey)}</td>{windows.flatMap((w) => [<td key={`avg${w}`}>{pct(row.byWindow[w]?.avg)}</td>, <td key={`rate${w}`}>{row.byWindow[w]?.successRate?.toFixed(1) ?? "-"}%</td>, <td key={`count${w}`}>{row.byWindow[w]?.samples ?? 0}</td>])}</tr>)}{!intersections.length && <tr><td colSpan={windows.length * 3 + 1}>{t.noWindow}</td></tr>}</tbody></table></div>}
            {tab === "daily" && <DailyTables data={data} windows={windows} lang={lang} />}
            {tab === "monthly" && <MonthlyTables data={data} windows={windows} lang={lang} />}
          </>
        )}
      </div>
    </div>
  );
}

function DailyTables({ data, windows, lang }) {
  const [window, setWindow] = useState(Math.max(...windows));
  const t = I18N[lang];
  const rows = Object.entries(data.daily?.[window] || {}).sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <>
      <div className="actions">
        {windows.map((w) => (
          <button key={w} className={`tab ${window === w ? "active" : ""}`} onClick={() => setWindow(w)}>
            {w} {t.years}
          </button>
        ))}
      </div>
      <div className="tableWrap" style={{ maxHeight: "55vh" }}>
        <table className="miniTable">
          <thead>
            <tr>
              <th>Date DD/MM</th>
              <th>{t.avg}</th>
              <th>{t.median}</th>
              <th>{t.rate}</th>
              <th>{t.samples}</th>
              <th>{t.best}</th>
              <th>{t.worst}</th>
              <th>Bull {t.avg} / N</th>
              <th>Bear {t.avg} / N</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, s]) => (
              <tr key={key}>
                <td className="ticker">{formatDateKey(key)}</td>
                <td className={cls(s.avg)}>{pct(s.avg)}</td>
                <td className={cls(s.median)}>{pct(s.median)}</td>
                <td>{s.successRate?.toFixed(1) ?? "-"}%</td>
                <td>{s.samples}</td>
                <td className={cls(s.best)}>{pct(s.best)}</td>
                <td className={cls(s.worst)}>{pct(s.worst)}</td>
                <td>{pct(s.bull?.avg)} / {s.bull?.samples ?? 0}</td>
                <td>{pct(s.bear?.avg)} / {s.bear?.samples ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MonthlyTables({ data, windows, lang }) {
  const t = I18N[lang];
  return (
    <div className="grid2">
      {windows.map((w) => (
        <div key={w}>
          <h3>{w} {t.years}</h3>
          <div className="tableWrap" style={{ maxHeight: "52vh" }}>
            <table className="miniTable">
              <thead>
                <tr>
                  <th>{t.month}</th>
                  <th>{t.avg}</th>
                  <th>{t.median}</th>
                  <th>{t.worst}</th>
                  <th>{t.rate}</th>
                  <th>{t.count}</th>
                  <th>Bull {t.avg} / N</th>
                  <th>Bear {t.avg} / N</th>
                </tr>
              </thead>
              <tbody>
                {(data.monthly?.[w] || []).map((m) => (
                  <tr key={m.month}>
                    <td>{t.monthsList[m.month - 1]}</td>
                    <td className={cls(m.avg)}>{pct(m.avg)}</td>
                    <td>{pct(m.median)}</td>
                    <td>{pct(m.worst)} ({m.worstYear ?? "-"})</td>
                    <td>{m.successRate?.toFixed(1) ?? "-"}%</td>
                    <td>{m.samples}</td>
                    <td>{pct(m.bull?.avg)} / {m.bull?.samples ?? 0}</td>
                    <td>{pct(m.bear?.avg)} / {m.bear?.samples ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
