"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { Card } from "../../components/ui/card.js";
import { Table } from "../../components/ui/table.js";
import { ALL_FAMOUS_ETF_TICKERS, getTickerCategories } from "../../lib/etfs";
import { categoryLabel } from "../../lib/category-labels";
import { buildResearchTimeline, compareResearchCandidates, parseCalendarDate, RESEARCH_YEARS, researchAnnualCurve, researchFunnel, researchQualityIssue } from "../../lib/seasonality-research";
import { buildCombinedRanking } from "../../lib/combined-ranking";
import { researchAdmissionReason, researchAssessment, researchNotice, researchTheme } from "../../lib/seasonality-notices";
import { validRegistrationOutcome, validateRegistrations } from "../../lib/local-backup";
import { MARKET_RANKING_KEY, createMarketRankingRegistration, marketRankingOutcome, saveMarketRanking, saveMarketRankingOutcomes, validateMarketRankings } from "../../lib/market-ranking-registry";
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
  const splitYear = String(Number(futureDate(0).slice(0, 4)) - 6);
  const [costPct, setCostPct] = useState("0");
  const [walkForward, setWalkForward] = useState(false);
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
  const [sensitivityStates, setSensitivityStates] = useState({});
  const [permutationStates, setPermutationStates] = useState({});
  const [combined, setCombined] = useState(null);
  const [marketRegistrations, setMarketRegistrations] = useState([]);
  const [marketRegistrationsLoaded, setMarketRegistrationsLoaded] = useState(false);
  const [marketRegistrationError, setMarketRegistrationError] = useState("");
  const [marketRegistrationNotice, setMarketRegistrationNotice] = useState("");
  const abortRef = useRef(null);
  const permutationJobs = useRef(new Map());
  const registrationsRef = useRef([]);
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
        validateRegistrations(parsed);
        registrationsRef.current = parsed;
        setRegistrations(parsed);
      }
      setRegistrationsLoaded(true);
    } catch (e) {
      setRegistrationError(`${text("Impossibile leggere le registrazioni", "Unable to read registrations")}: ${e.message}`);
    }
    try {
      const saved = localStorage.getItem(MARKET_RANKING_KEY);
      setMarketRegistrations(saved ? validateMarketRankings(JSON.parse(saved)) : []);
      setMarketRegistrationsLoaded(true);
    } catch (e) {
      setMarketRegistrationError(`${text("Impossibile leggere il registro classifiche", "Unable to read ranking registry")}: ${e.message}`);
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
    return () => {
      abortRef.current?.abort();
      for (const job of permutationJobs.current.values()) {
        job.controller.abort();
        job.worker?.terminate();
      }
      permutationJobs.current.clear();
    };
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
        costPct === "" || !Number.isFinite(Number(costPct)) || Number(costPct) < 0 || Number(costPct) >= 100 ||
        !Number.isInteger(Number(splitYear))) {
      setError(text("Controlla date e soglie: date future entro un anno; ricerca tra 5 e 93 giorni; copertura 50–100%; successo 0–100%; rendimento medio numerico; anno di separazione tra 1970 e l'anno scorso.", "Check dates and thresholds: future dates within one year; search range 5–93 days; coverage 50–100%; success 0–100%; numeric average return; split year between 1970 and last year."));
      return;
    }
    const controller = new AbortController();
    for (const job of permutationJobs.current.values()) {
      job.controller.abort();
      job.worker?.terminate();
    }
    permutationJobs.current.clear();
    setPermutationStates({});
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
    setSensitivityStates({});
    setCombined(null);
    setMarketRegistrationNotice("");
    setProgress({ done: 0, total: tickers.length, tickers, scope, startedAt: new Date().toISOString(), cancelled: false, mode, start, end, regime, trend, coverage, minSuccess, minAverage, splitYear, costPct, walkForward });
    let cursor = 0;
    const collected = [];
    const collectedReports = [];
    await Promise.all(Array.from({ length: Math.min(3, tickers.length) }, async () => {
      while (cursor < tickers.length && !controller.signal.aborted) {
        const ticker = tickers[cursor++];
        try {
          const reference = ["SHV", "BIL"].includes(ticker);
          const query = new URLSearchParams({ ticker, start, end, mode: reference ? "exact" : mode, regime, trend, coverage, minSuccess, splitYear, costPct, walkForward: walkForward ? "1" : "0" });
          if (minAverage !== "" && !reference) query.set("minAverage", minAverage);
          const response = await fetch(`/api/seasonality-research?${query}`, { signal: controller.signal, cache: "no-store" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
          if (!Array.isArray(data.results)) throw new Error("Risultati API non validi");
          const { results, snapshotId, ...metadata } = data;
          if (data.benchmarkError) setWarnings((current) => [...current, `${ticker}: ${data.benchmarkError}`]);
          if (data.missingAdjusted || data.missingBenchmarkAdjusted) setPriceWarnings((current) => [...current, `${ticker}: ETF ${data.missingAdjusted}, SPY ${data.missingBenchmarkAdjusted}`]);
          if (!reference && mode === "search" && !data.eligibleWindows && data.quality?.status !== "invalid") setInsufficient((current) => current + 1);
          const newRows = results.map((result) => ({ ticker, reference, name: data.name, ...result, snapshotId, qualifyingWindows: data.qualifyingWindows, firstPriceDate: data.firstPriceDate, lastPriceDate: data.lastPriceDate, fetchedAt: data.fetchedAt, archive: data.archive, benchmarkArchive: data.benchmarkArchive }));
          collected.push(...newRows);
          setRows((current) => [...current, ...newRows]);
          const report = { ...metadata, ticker, resultCount: results.length };
          collectedReports.push(report);
          setReports((current) => [...current, report]);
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
    const admitted = collected.filter((item) => !item.reference && item.admission.eligible && item.snapshotId);
    if (!controller.signal.aborted && mode === "search" && admitted.length <= 20) {
      const byTicker = [...new Map(admitted.map((item) => [item.ticker, item.snapshotId])).entries()];
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(3, byTicker.length) }, async () => {
        while (next < byTicker.length && !controller.signal.aborted) {
          const [ticker, snapshotId] = byTicker[next++];
          await runSensitivity(ticker, snapshotId, controller.signal);
        }
      }));
    }
    if (!controller.signal.aborted) {
      setCombined({ status: "loading" });
      try {
        const result = await buildCombinedRanking(tickers, collectedReports, {
          signal: controller.signal, today: new Date().toISOString().slice(0, 10),
        });
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
        setCombined({ status: "done", ...result });
        if (result.ranked.length) {
          if (!marketRegistrationsLoaded) {
            setMarketRegistrationError(text("Registro classifiche non caricato: salvataggio bloccato.", "Ranking registry not loaded: saving is blocked."));
          } else {
            try {
              const snapshot = createMarketRankingRegistration(result, tickers, scope, new Date().toISOString());
              const saved = await saveMarketRanking(localStorage, navigator.locks, snapshot, controller.signal);
              setMarketRegistrations(saved.saved);
              setMarketRegistrationError("");
              setMarketRegistrationNotice(saved.added
                ? text("Prima classifica del giorno registrata.", "First ranking of the day registered.")
                : text("La prima classifica del giorno è già registrata e non è stata modificata.", "The first ranking of the day was already registered and was not changed."));
            } catch (registrationFailure) {
              if (controller.signal.aborted) throw registrationFailure;
              setMarketRegistrationError(`${text("Classifica non registrata", "Ranking not registered")}: ${registrationFailure.message}`);
            }
          }
        }
      } catch (e) {
        if (!controller.signal.aborted && e.name !== "AbortError") {
          setCombined({ status: "error", error: e.message || String(e) });
        }
      }
    }
    if (controller.signal.aborted) setCombined({ status: "cancelled" });
    setProgress((current) => ({ ...current, cancelled: controller.signal.aborted, finishedAt: new Date().toISOString() }));
    setRunning(false);
    if (abortRef.current === controller) abortRef.current = null;
  }

  async function runSensitivity(ticker, snapshotId, signal) {
    setSensitivityStates((current) => ({ ...current, [ticker]: { loading: true } }));
    try {
      const query = new URLSearchParams({ ticker, sensitivity: snapshotId });
      const response = await fetch(`/api/seasonality-research?${query}`, { signal, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (!Array.isArray(data.results)) throw new Error("Risultati sensibilità non validi");
      setRows((current) => current.map((item) => {
        if (item.ticker !== ticker || item.snapshotId !== snapshotId) return item;
        const sensitivity = data.results.find((result) => result.zoneStart === item.zoneStart && result.zoneEnd === item.zoneEnd);
        return sensitivity ? { ...item, sensitivity } : item;
      }));
      setSensitivityStates((current) => ({ ...current, [ticker]: { done: true } }));
    } catch (e) {
      setSensitivityStates((current) => ({ ...current, [ticker]: { error: e.name === "AbortError" ? text("Verifica interrotta", "Check cancelled") : e.message || String(e) } }));
    }
  }

  async function runPermutation(ticker, snapshotId) {
    if (permutationJobs.current.has(ticker)) return;
    const job = { controller: new AbortController(), worker: null };
    permutationJobs.current.set(ticker, job);
    setRows((current) => current.map((row) => {
      if (row.ticker !== ticker || row.snapshotId !== snapshotId) return row;
      const remaining = { ...row };
      delete remaining.permutation;
      return remaining;
    }));
    setPermutationStates((current) => ({ ...current, [ticker]: { loading: true, completed: 0 } }));
    try {
      const query = new URLSearchParams({ ticker, training: snapshotId });
      const response = await fetch(`/api/seasonality-research?${query}`, { signal: job.controller.signal, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (permutationJobs.current.get(ticker) !== job) return;
      const worker = new Worker(new URL("./permutation-worker.js", import.meta.url), { type: "module" });
      job.worker = worker;
      worker.onmessage = ({ data: message }) => {
        if (permutationJobs.current.get(ticker) !== job) return;
        if (message.result || message.error) {
          worker.terminate();
          permutationJobs.current.delete(ticker);
          if (message.result) setRows((current) => current.map((row) =>
            row.ticker === ticker && row.snapshotId === snapshotId ? { ...row, permutation: message.result } : row));
          setPermutationStates((current) => ({ ...current, [ticker]: message.error ? { error: message.error } : { result: message.result } }));
        } else {
          setPermutationStates((current) => ({ ...current, [ticker]: { loading: true, completed: message.completed, total: message.total } }));
        }
      };
      worker.onerror = (error) => {
        worker.terminate();
        if (permutationJobs.current.get(ticker) !== job) return;
        permutationJobs.current.delete(ticker);
        setPermutationStates((current) => ({ ...current, [ticker]: { error: error.message || text("Errore nel test", "Test failed") } }));
      };
      worker.postMessage(data);
    } catch (error) {
      if (permutationJobs.current.get(ticker) !== job) return;
      permutationJobs.current.delete(ticker);
      setPermutationStates((current) => ({ ...current, [ticker]: { error: error.message || String(error) } }));
    }
  }

  function cancelPermutation(ticker) {
    const job = permutationJobs.current.get(ticker);
    if (!job) return;
    job.controller.abort();
    job.worker?.terminate();
    permutationJobs.current.delete(ticker);
    setPermutationStates((current) => ({ ...current, [ticker]: { cancelled: true } }));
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
    setCostPct(progress.costPct);
    setWalkForward(progress.walkForward);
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
      parameters: { mode: progress.mode, scope: progress.scope, tickers: progress.tickers, start: progress.start, end: progress.end, splitYear: progress.splitYear, regime: progress.regime, trend: progress.trend, coverage: progress.coverage, minSuccess: progress.minSuccess, minAverage: progress.minAverage, costPct: progress.costPct },
      comparison: { ...item.comparison, observations: undefined }, admission: item.admission, stability: item.stability,
    };
    const next = [...registrationsRef.current, snapshot];
    try {
      localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(next));
      registrationsRef.current = next;
      setRegistrations(next);
      setRegistrationError("");
    } catch (e) {
      setRegistrationError(`${text("Impossibile salvare la registrazione", "Unable to save registration")}: ${e.message}`);
    }
  }

  function saveRegistrationOutcome(item, index, data) {
    if (data.ticker !== item.ticker || data.startDate !== item.startDate || data.endDate !== item.endDate || data.costPct !== Number(item.parameters?.costPct ?? 0)) throw new Error(text("La risposta non corrisponde alla registrazione", "Response does not match the registration"));
    const outcome = { entryDate: data.entryDate, exitDate: data.exitDate, returnPct: data.returnPct,
      missingAdjusted: data.missingAdjusted, asOf: data.asOf, archive: data.archive, checkedAt: new Date().toISOString() };
    if (!validRegistrationOutcome(outcome)) throw new Error(text("Risultato non valido", "Invalid result"));
    const current = registrationsRef.current;
    if (current[index]?.registeredAt !== item.registeredAt || current[index]?.ticker !== item.ticker || current[index]?.outcome !== item.outcome) throw new Error(text("Registrazione cambiata durante la verifica", "Registration changed during verification"));
    const next = current.map((entry, position) => position === index ? { ...entry, outcome } : entry);
    localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(next));
    registrationsRef.current = next;
    setRegistrations(next);
    setRegistrationError("");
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
  const invalidReports = useMemo(() => reports.filter((report) => report.quality?.status === "invalid"), [reports]);
  const uncheckedReports = useMemo(() => reports.filter((report) => report.quality?.status === "insufficient"), [reports]);
  const funnel = useMemo(() => progress ? researchFunnel(progress.tickers, reports, failures) : null, [progress, reports, failures]);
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
  const renderResult = (item) => <ResearchResult key={`${item.ticker}-${item.zoneStart}`} item={item} lang={lang}
    onHistory={() => openTicker(item.ticker)} onRegister={() => registerSelection(item)}
    sensitivityState={sensitivityStates[item.ticker]} onSensitivity={() => runSensitivity(item.ticker, item.snapshotId)}
    permutationState={permutationStates[item.ticker]} onPermutation={() => runPermutation(item.ticker, item.snapshotId)}
    onCancelPermutation={() => cancelPermutation(item.ticker)} />;

  return (
    <main className="page">
      <Navigation lang={lang} active="seasonality" />
      <h1 className="title">{text("Laboratorio stagionalità", "Seasonality lab")}</h1>
      <p className="subtitle">{text("Confronta le finestre future con periodi ordinari e controlla la solidità dei risultati.", "Compare future windows with ordinary periods and check the robustness of results.")}</p>
      <p className="seasonResearchNotice">{text("Esplorazione storica: nessun potere predittivo dimostrato. Le curve e i rendimenti passati non garantiscono risultati futuri.", "Historical exploration: no predictive power demonstrated. Past curves and returns do not guarantee future results.")}</p>
      <Card as="form" className="seasonResearchForm" onSubmit={startAnalysis}>
        <label>{text("Analisi", "Analysis")}<select value={mode} onChange={(e) => setMode(e.target.value)} disabled={running}><option value="search">{text("Cerca finestre future", "Find future windows")}</option><option value="exact">{text("Periodo esatto", "Exact period")}</option></select></label>
        <label>{text("Universo", "Universe")}<select value={scope} onChange={(e) => setScope(e.target.value)} disabled={running}><option value="watchlist">Watchlist ({watchlist.length})</option>{(screenerTickers.length > 0 || scope === "screener") && <option value="screener">{text("Filtrati nello screener", "Screener selection")} ({screenerTickers.length})</option>}<option value="custom">{text("Ticker scelti", "Selected tickers")}</option><option value="catalog">{text(`Intero catalogo (${ALL_FAMOUS_ETF_TICKERS.length})`, `Entire catalog (${ALL_FAMOUS_ETF_TICKERS.length})`)}</option></select></label>
        {scope === "custom" && <label>{text("Ticker separati da virgola", "Comma-separated tickers")}<input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="SPY, QQQ" disabled={running} /></label>}
        <label>{text("Dal", "From")}<input type="date" value={start} onChange={(e) => setStart(e.target.value)} disabled={running} required /></label>
        <label>{text("Al", "To")}<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} disabled={running} required /></label>
        <label>{text("Regime storico", "Historical regime")}<select value={regime} onChange={(e) => setRegime(e.target.value)} disabled={running}><option value="all">{text("Tutti", "All")}</option><option value="bull">Bull</option><option value="bear">Bear</option></select></label>
        <label>{text("Trend ETF precedente", "Prior ETF trend")}<select value={trend} onChange={(e) => setTrend(e.target.value)} disabled={running}><option value="all">{text("Tutti", "All")}</option><option value="up">{text("Positivo", "Positive")}</option><option value="down">{text("Nullo o negativo", "Flat or negative")}</option></select></label>
        <label>{text("Copertura minima (%)", "Minimum coverage (%)")}<input type="number" min="50" max="100" step="1" value={coverage} onChange={(e) => setCoverage(e.target.value)} disabled={running} required /></label>
        {mode === "search" && <label>{text("Successo minimo (%)", "Minimum success (%)")}<input type="number" min="0" max="100" step="1" value={minSuccess} onChange={(e) => setMinSuccess(e.target.value)} disabled={running} required /></label>}
        <label>{text("Rendimento medio minimo nella scelta (%)", "Minimum average return in selection (%)")}<input type="number" step="any" value={minAverage} onChange={(e) => setMinAverage(e.target.value)} placeholder={text("Nessuna soglia", "No threshold")} disabled={running} /></label>
        <p className="hint">{text("Scelta fino al", "Selection through")} {splitYear} · {text("verifica", "verification")} {Number(splitYear) + 1}–{Number(splitYear) + 5}</p>
        <label>{text("Costi stimati totali andata e ritorno (%)", "Estimated round-trip costs (%)")}<input type="number" min="0" max="99.99" step="0.01" value={costPct} onChange={(e) => setCostPct(e.target.value)} disabled={running} required /></label>
        <label className="checkField"><input type="checkbox" checked={walkForward} onChange={(e) => setWalkForward(e.target.checked)} disabled={running} /> {text("Calcola walk-forward annuale (più lento)", "Calculate annual walk-forward (slower)")}</label>
        <div className="actions"><Button type="submit" className="button primary" disabled={running || exporting}>{text("Avvia analisi", "Start analysis")}</Button>{running && <Button type="button" variant="outline" className="button" onClick={() => abortRef.current?.abort()}>{text("Interrompi", "Cancel")}</Button>}</div>
      </Card>
      <p className="hint">{text("La soglia di rendimento medio riguarda ogni orizzonte sufficiente della scelta, non il confronto o il controllo successivo. Non è una soglia di vantaggio sui periodi ordinari.", "The average return threshold applies to every sufficient selection horizon, not to the subsequent comparison or check. It is not a threshold for advantage over ordinary periods.")}</p>
      <p className="hint">{text("SGLN è stato sostituito nel catalogo da SGLN.L (Londra, GBp): su Yahoo il simbolo SGLN identifica un'altra società. Watchlist e registrazioni salvate non vengono modificate.", "SGLN was replaced in the catalog by SGLN.L (London, GBp): Yahoo ticker SGLN identifies a different company. Saved watchlists and registrations are unchanged.")}</p>
      <p className="hint">{text("Gli ultimi cinque anni completi sono mostrati solo come esito: non entrano nei filtri, nel punteggio o nell'ordine stagionale. Le finestre sono attribuite all'anno di uscita. Se risultati già osservati influenzano modifiche o scelte successive, la verifica non è più indipendente.", "The latest five complete years are shown as outcomes only: they do not enter seasonal filters, scoring or ranking. Windows are assigned to their exit year. Previously inspected results are no longer independent if they influence subsequent changes or choices.")}</p>
      <details className="seasonMethod"><summary>{text("Metodologia e limiti", "Methodology and limitations")}</summary>
      <p className="hint">{text("Ricerca: intervallo massimo 93 giorni, durate da 5 a 60 giorni a passi di 5. Tutte le candidate che superano i filtri iniziali sono valutate; finestre sovrapposte o consecutive formano una zona rappresentata dalla migliore. Periodo esatto: usa entrambe le date selezionate.", "Search: up to 93 days, with durations of 5–60 days in 5-day steps. All candidates passing initial filters are evaluated; overlapping or consecutive windows form a zone represented by its best window. Exact period uses both selected dates.")}</p>
      <p className="hint">{text("La copertura confronta gli anni osservati con quelli richiesti; servono anche almeno 5 campioni nel regime scelto. Il punteggio è il successo minimo tra i soli orizzonti sufficienti: ETF con storici diversi non sono direttamente comparabili.", "Coverage compares observed and requested years; at least 5 samples in the selected regime are also required. The score is the minimum win rate across sufficient horizons only: ETFs with different histories are not directly comparable.")}</p>
      <p className="hint">{text("Rendimento medio minimo facoltativo: la media della finestra, non annualizzata, deve raggiungere la soglia in tutti gli orizzonti sufficienti (10, 15, 20 o 30 anni), dopo i filtri regime e trend. Senza orizzonti sufficienti la finestra è esclusa; lascia vuoto per non filtrare.", "Optional minimum average return: the non-annualized window average must meet the threshold in every sufficient horizon (10, 15, 20 or 30 years), after the regime and trend filters. Windows without a sufficient horizon are excluded; leave blank to disable the filter.")}</p>
      <p className="seasonResearchNotice">{text("Legenda: sulla sola scelta servono almeno 5 casi, successo ≥60%, mediana positiva, vantaggio positivo sul resto dell'anno in almeno 5 anni confrontabili e stabilità ≥70% su almeno 24 varianti. Il vantaggio è la differenza fra i rendimenti logaritmici medi per seduta nella finestra e nel resto dei medesimi anni, senza sovrapposizioni; il costo stimato è applicato alla finestra, non al resto. Per le finestre a cavallo d'anno si usano entrambi gli anni. L'ordine usa il punteggio storico 0–100: 40% successo minimo, 25% mediana, 20% perdita peggiore e 15% numero di casi, con componenti limitate a 0–100. I risultati non sono probabilità né previsioni.", "Legend: selection alone requires at least 5 cases, ≥60% wins, positive median, positive advantage over the rest of the year in at least 5 matched years and ≥70% stability over at least 24 variants. Advantage is the difference between average log returns per session inside the window and in the non-overlapping remainder of the same years; estimated cost applies to the window, not the remainder. Cross-year windows use both years. Ordering uses the historical 0–100 score: 40% minimum win rate, 25% median, 20% worst loss and 15% sample count, with components capped at 0–100. Results are not probabilities or forecasts.")}</p>
      <p className="hint">{text("Formula: 0,40 × S + 0,25 × limita(50 + 10 × M) + 0,20 × limita(100 + 10 × P) + 0,15 × limita(5 × N). S è il successo minimo, M la mediana minima, P il rendimento peggiore e N il numero minimo di casi fra gli orizzonti sufficienti; limita mantiene ogni componente fra 0 e 100.", "Formula: 0.40 × S + 0.25 × clamp(50 + 10 × M) + 0.20 × clamp(100 + 10 × P) + 0.15 × clamp(5 × N). S is minimum win rate, M minimum median, P worst return and N minimum sample count across sufficient horizons; clamp limits each component to 0–100.")}</p>
      <p className="hint">{text("Test su richiesta per ETF: 1.000 scorrimenti circolari indipendenti dei rendimenti giornalieri per anno; ogni volta si ripete la selezione e si registra il punteggio migliore. p = (1 + simulazioni con punteggio almeno pari al reale) / 1.001. È disponibile solo per ETF con finestre ammesse: selezionare fra questi o fra intervalli e strategie provati non è corretto dal test. Lo scorrimento altera la stagionalità della volatilità e può alterare i rapporti con SPY. Non dimostra un'opportunità futura.", "On-demand test per ETF: 1,000 independent circular shifts of daily returns by year; selection is repeated each time and the best score is recorded. p = (1 + simulations scoring at least as high as observed) / 1,001. The test is available only for ETFs with admitted windows; selecting among these, or among tried ranges and strategies, is not corrected. Shifting changes volatility seasonality and may alter relationships with SPY. It does not prove a future opportunity.")}</p>
      <p className="hint">{text("Trend ETF: rendimento dalla chiusura di 20 sedute prima alla chiusura di ingresso; se mancano dati sufficienti il trend è sconosciuto. Il filtro si combina con il regime SPY e richiede almeno 5 campioni. La chiusura di ingresso è nota solo a fine seduta.", "ETF trend: return from the close 20 sessions earlier to the entry close; insufficient history means unknown trend. The filter combines with the SPY regime and requires at least 5 samples. The entry close is only known at the end of the session.")}</p>
      <p className="seasonResearchNotice">{text("Dati Yahoo rettificati: rendimento netto stimato = (1 + rendimento lordo) × (1 − costo totale) − 1. Il costo è applicato alle finestre e a SPY; tasse e cambio non inclusi. Il TER è già nel prezzo. Bull/bear usa SPY e SMA200 all'ingresso. Il controllo qualità che esclude serie usa soltanto gli anni di scelta; le quotazioni rettificate mancanti sono segnalate.", "Adjusted Yahoo data: estimated net return = (1 + gross return) × (1 − total cost) − 1. Cost applies to windows and SPY; taxes and currency conversion are excluded. The expense ratio is already in the price. Bull/bear uses SPY and its 200-day average at entry. The quality check that excludes series uses only selection years; missing adjusted quotes are reported.")}</p>
      </details>
      {scope === "catalog" && <p className="hint">{text("Il catalogo completo richiede molte richieste Yahoo e può impiegare tempo o incontrare limiti. Interrompi arresta l'invio di nuove richieste; quelle già avviate possono continuare sul server.", "Scanning the full catalog sends many Yahoo requests and may take time or hit rate limits. Cancel stops new requests; those already started may continue on the server.")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {retryNotice && <p role="status">{retryNotice}</p>}
      <RegisteredSelections registrations={registrations} loaded={registrationsLoaded} error={registrationError} lang={lang} onSaveOutcome={saveRegistrationOutcome} />
      <RegisteredMarketRankings registrations={marketRegistrations} loaded={marketRegistrationsLoaded} error={marketRegistrationError}
        notice={marketRegistrationNotice} lang={lang} onChange={setMarketRegistrations} />
      {running && <LoadingIndicator>{text("Analisi stagionale in corso", "Seasonality analysis in progress")}</LoadingIndicator>}
      {progress && <p role="status">{text("Elaborati", "Processed")} {progress.done}/{progress.total} · {text("errori", "errors")}: {failures.length}{progress.mode === "search" ? ` · ${text("storico/filtri insufficienti", "insufficient history/filters")}: ${insufficient}` : ""}{progress.cancelled ? ` · ${text("interrotto", "cancelled")}` : ""}<br />{progress.mode === "search" ? text("Ricerca", "Search") : text("Periodo esatto", "Exact period")}: {progress.start} → {progress.end} · {text("selezione fino al", "selection through")} {progress.splitYear} · {text("regime", "regime")}: {progress.regime} · trend: {progress.trend} · {text("copertura", "coverage")}: {progress.coverage}%{progress.mode === "search" ? ` · ${text("successo minimo", "minimum win rate")}: ${progress.minSuccess}%` : ""}{progress.minAverage !== "" ? ` · ${text("rendimento medio minimo nella scelta", "minimum average return in selection")}: ${progress.minAverage}%` : ""}</p>}
      {progress && <p className="hint">{text("Costi stimati nell'analisi", "Estimated costs in this analysis")}: {progress.costPct}% · Walk-forward: {progress.walkForward ? text("richiesto", "requested") : text("non richiesto", "not requested")}</p>}
      {funnel && <section className="seasonOverview"><h2>{text("Imbuto degli strumenti", "Instrument funnel")}</h2>
        <p className="hint">{text("Ogni strumento conta una volta, allo stadio più avanzato raggiunto da una sua finestra. Confronto include successo, mediana e vantaggio; BIL e SHV sono riferimenti separati. I risultati parziali o interrotti non sono definitivi.", "Each instrument is counted once, at the furthest stage reached by any window. Comparison includes win rate, median and advantage; BIL and SHV are separate references. Partial or cancelled results are not final.")}</p>
        <div className="seasonFunnel">{[
          [text("Da elaborare", "Pending"), funnel.pending], [text("Errori", "Errors"), funnel.error], [text("Dati non validi", "Invalid data"), funnel.invalid],
          [text("Liquidità", "Cash references"), funnel.reference], [text("Storico insufficiente", "Insufficient history"), funnel.history],
          [text("Successo iniziale", "Initial success"), funnel.success], [text("Rendimento iniziale", "Initial return"), funnel.average],
          [text("Confronto o vantaggio", "Comparison or advantage"), funnel.comparison], [text("Stabilità", "Stability"), funnel.stability],
          [text("Ammessi", "Admitted"), funnel.admitted],
        ].map(([label, count]) => <span key={label}><strong>{count}</strong> {label}</span>)}</div>
      </section>}
      {progress && <div className="actions"><button type="button" className="button" onClick={exportExcel} disabled={running || exporting}>{exporting ? text("Preparazione Excel…", "Preparing Excel…") : text("Esporta Excel", "Export Excel")}</button></div>}
      {progress && <p className="hint">{text("Excel include tutte le zone rappresentative caricate, la qualità dei dati e le verifiche di sensibilità e permutazione completate, con i punteggi simulati. Le altre candidate non sono esportate. Un'analisi interrotta è parziale.", "Excel includes all loaded representative zones, data quality, and completed sensitivity and permutation checks, including simulated scores. Other candidates are not exported. A cancelled analysis is partial.")}</p>}
      {exportError && <p className="error" role="alert">{exportError}</p>}
      {failures.length > 0 && <details><summary>{text("Mostra errori dei ticker", "Show ticker errors")} ({failures.length})</summary><p className="hint">{text("Un errore Yahoo non prova che il ticker non esista. Gli errori temporanei sono da ritentare.", "A Yahoo error does not prove a ticker does not exist. Retry temporary failures.")}</p><button type="button" className="button small" onClick={prepareRetry} disabled={running || exporting}>{text("Prepara nuovo tentativo", "Prepare retry")}</button><ul>{failures.map((item) => <li key={item.ticker}>{item.ticker} · {item.kind === "temporary" ? text("temporaneo: ritentare", "temporary: retry") : text("causa non verificata", "unverified cause")}: {item.message}</li>)}</ul></details>}
      {invalidReports.length > 0 && <details><summary className="error">{text("Serie escluse: dati non validi", "Excluded series: invalid data")} ({invalidReports.length})</summary><p className="hint">{text("Soglie euristiche, non prova di errore: possibili eventi reali o illiquidità.", "Heuristic thresholds, not proof of error: real events or illiquidity are possible.")}</p><ul>{invalidReports.map((report) => <li key={report.ticker}><strong>{report.ticker}</strong>: {report.quality.issues.map((issue) => researchQualityIssue(issue, lang)).join("; ")}</li>)}</ul></details>}
      {uncheckedReports.length > 0 && <details><summary>{text("Controllo qualità insufficiente", "Insufficient quality check")} ({uncheckedReports.length})</summary><p className="hint">{text("Meno di 252 chiusure rettificate: la serie non è stata dichiarata valida.", "Fewer than 252 adjusted closes: the series has not been declared valid.")}</p><ul>{uncheckedReports.map((report) => <li key={report.ticker}>{report.ticker} · {report.quality.samples} {text("quotazioni", "quotes")}</li>)}</ul></details>}
      {warnings.length > 0 && <details><summary className="error">{text("Benchmark SPY non disponibile", "SPY benchmark unavailable")} ({warnings.length})</summary><ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
      {priceWarnings.length > 0 && <details><summary className="error">{text("Quotazioni senza chiusura rettificata escluse", "Quotes without adjusted close excluded")} ({priceWarnings.length})</summary><ul>{priceWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
      {metadataWarnings.length > 0 && <details><summary className="error">{text("Metadati o cambio non disponibili", "Metadata or exchange rate unavailable")} ({metadataWarnings.length})</summary><ul>{metadataWarnings.map((report) => <li key={report.ticker}>{report.ticker}: {[report.metadataError, report.fx?.error].filter(Boolean).join("; ")}</li>)}</ul></details>}
      {progress && <CombinedRanking key={progress.startedAt} combined={combined} reports={reports} lang={lang} />}
      {!running && best && <ResearchOverview item={best} lang={lang} splitYear={progress.splitYear} mode={progress.mode} />}
      {!running && progress?.walkForward && <WalkForwardResults reports={reports} lang={lang} />}
      {!running && sortedRows.length > 0 && <ResearchTimeline rows={sortedRows} start={progress.start} end={progress.end} lang={lang} />}
      {referenceRows.length > 0 && <section className="seasonOverview"><h2>{text("Liquidità · fuori classifica", "Cash equivalents · outside ranking")}</h2><p className="hint">{text("SHV e BIL sono riferimenti su titoli di Stato a breve, non segnali stagionali; prezzo e distribuzioni possono distorcere il confronto. Mostrato il periodo completo, senza le soglie di ricerca.", "SHV and BIL are short-term Treasury references, not seasonal signals; prices and distributions can distort comparisons. The full period is shown without search thresholds.")}</p>{referenceRows.map((item) => <p key={item.ticker}><strong>{item.ticker}</strong> · {item.startDate} → {item.endDate} · {text("media 10 anni", "10-year average")}: {pct(item.periods[10].average)} · N {item.periods[10].samples} {item.periods[10].sufficient ? "" : text("(storico insufficiente)", "(insufficient history)")}</p>)}</section>}
      <div className="seasonResultsHead"><h2>{text("Zone in classifica", "Ranked zones")} ({sortedRows.length})</h2></div>
      <p className="hint">{text("Ordine per punteggio della scelta, poi perdita peggiore nella scelta. I gruppi tematici seguono la loro migliore zona e non dimostrano correlazione.", "Sorted by selection score, then worst selection return. Theme groups follow their best zone and do not establish correlation.")}</p>
      {progress?.mode === "search" && sortedRows.length > 0 && <p className="hint">{text("Sensibilità dell'intervallo: sei ricerche traslate; automatica fino a 20 zone ammesse, altrimenti su richiesta. Non modifica la classifica.", "Range sensitivity: six shifted searches; automatic for up to 20 admitted zones, otherwise on request. It does not change ranking.")}</p>}
      {!running && progress && !progress.cancelled && !sortedRows.length && <p>{text("Nessuna zona supera tutte le soglie. Controlla anche le zone escluse e gli errori.", "No zone meets all thresholds. Check excluded zones and errors too.")}</p>}
      {groups.length > 0 && <ResearchPagination lang={lang} unit={text("Gruppi per pagina", "Groups per page")} page={page} pageSize={pageSize} pageCount={pageCount} total={groups.length} shown={pageRows.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />}
      <div className={pageSize === 0 && pageRows.length > 0 ? "seasonResearchScroll" : undefined} tabIndex={pageSize === 0 && pageRows.length > 0 ? 0 : undefined} role={pageSize === 0 && pageRows.length > 0 ? "region" : undefined} aria-label={pageSize === 0 && pageRows.length > 0 ? text("Tutti i risultati dettagliati", "All detailed results") : undefined}>
        {pageRows.map((group) => group.theme && group.items.length > 1
          ? <details className="seasonOverview seasonThemeGroup" key={group.theme}><summary><strong>{group.theme === "health" ? text("Salute, biotech e farmaceutici", "Health, biotech and pharmaceuticals") : text("Oro fisico", "Physical gold")}</strong> · {group.items.length} {text("zone", "zones")} · {group.items.map((item) => item.ticker).join(", ")} · {text("migliore", "best")}: {group.items[0].ticker} ({group.items[0].ranking.toFixed(1)}/100)</summary><p className="hint">{text("Raggruppamento tematico indicativo: statistiche individuali, non un portafoglio aggregato.", "Indicative theme group: individual statistics, not an aggregated portfolio.")}</p>{group.items.map(renderResult)}</details>
          : renderResult(group.items[0]))}
      </div>
      {pageCount > 1 && <ResearchPagination lang={lang} unit={text("Gruppi per pagina", "Groups per page")} page={page} pageSize={pageSize} pageCount={pageCount} total={groups.length} shown={pageRows.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />}
      {rejectedRows.length > 0 && <details className="seasonOverview"><summary>{text("Zone escluse dalla classifica", "Zones excluded from ranking")} ({rejectedRows.length})</summary>{rejectedRows.map((item) => {
        const notice = researchNotice(item.ticker, lang);
        return <details key={`${item.ticker}-${item.zoneStart}`}><summary><strong className={`seasonRating ${item.rating}`}>● {item.ticker}</strong> · {item.zoneStart} → {item.zoneEnd}: {item.admission.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; ")}</summary>
          <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate} · {text("scelta", "selection")}: {item.selection.successRate == null ? "–" : `${item.selection.successRate.toFixed(1)}%`} · N {item.selection.samples} · {text("mediana", "median")} {pct(item.selection.median)} · {text("vantaggio per seduta", "advantage per session")} {item.admission.advantage == null ? "–" : `${item.admission.advantage.toFixed(3)} pp`} · {text("stabilità", "stability")} {item.stability.stable}/{item.stability.valid}.</p>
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

function CombinedRanking({ combined, reports, lang }) {
  const [page, setPage] = useState(1);
  const [minRsi, setMinRsi] = useState("");
  const [maxTer, setMaxTer] = useState("");
  const text = (italian, english) => lang === "it" ? italian : english;
  const reportsByTicker = useMemo(() => new Map(reports.map((report) => [report.ticker, report])), [reports]);
  const validFilters = (minRsi === "" || (Number.isFinite(Number(minRsi)) && Number(minRsi) >= 0 && Number(minRsi) <= 100)) &&
    (maxTer === "" || (Number.isFinite(Number(maxTer)) && Number(maxTer) >= 0));
  const ranked = combined?.status === "done" ? combined.ranked : [];
  const filtered = validFilters ? ranked.filter(({ row, context }) => {
    const ter = reportsByTicker.get(row.ticker)?.expenseRatio;
    return (minRsi === "" || (Number.isFinite(context.rsi) && context.rsi >= Number(minRsi))) &&
      (maxTer === "" || (Number.isFinite(ter) && ter <= Number(maxTer)));
  }) : [];
  const pageCount = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pageCount);
  const shown = filtered.slice((currentPage - 1) * 20, currentPage * 20);
  const reasons = {
    no_benchmark: text("categoria senza benchmark definito", "category has no defined benchmark"),
    invalid_history: text("snapshot o storico non valido", "invalid snapshot or history"),
    invalid_date: text("data di riferimento non valida", "invalid reference date"),
    stale: text("snapshot o seduta oltre sette giorni", "snapshot or session more than seven days old"),
    insufficient_history: text("meno di 252 sedute disponibili", "fewer than 252 sessions available"),
    insufficient_common: text("meno di 64 sedute comuni", "fewer than 64 common sessions"),
    missing_adjusted: text("prezzi rettificati necessari mancanti", "required adjusted prices missing"),
    exchange_rate: text("cambio o valuta non disponibile", "exchange rate or currency unavailable"),
    invalid_scores: text("componenti di mercato non valide", "invalid market components"),
    request_failed: text("richiesta dati non riuscita", "data request failed"),
  };
  const number = (value) => Number.isFinite(value) ? value.toFixed(1) : "–";
  return <section className="seasonOverview combinedRanking" aria-labelledby="combined-ranking-title">
    <h2 id="combined-ranking-title">{text("Classifica combinata", "Combined ranking")}</h2>
    <p className="hint">{text("Ordinamento descrittivo degli ETF selezionati, indipendente dalle finestre e dai filtri stagionali. Una riga per ticker.", "Descriptive ordering of selected ETFs, independent of seasonal windows and filters. One row per ticker.")}</p>
    <p className="seasonResearchNotice">{text("Nessun potere predittivo dimostrato: il punteggio non è una probabilità, una previsione o un consiglio di acquisto. Il confronto tra classi di attivo diverse comporta rischi differenti.", "No predictive power demonstrated: the score is not a probability, forecast or buy recommendation. Different asset classes have different risks.")}</p>
    <details className="combinedMethod"><summary>{text("Come viene calcolata", "How it is calculated")}</summary>
      <p>{text("La stagionalità non entra nel punteggio né seleziona gli ETF. Forza relativa: 25/55 (circa 45,45%), calcolata come 50 + 2,5 × differenza di rendimento in punti percentuali su 63 sedute comuni, limitata a 0–100.", "Seasonality neither contributes to the score nor selects ETFs. Relative strength: 25/55 (about 45.45%), calculated as 50 + 2.5 × return difference in percentage points over 63 common sessions, capped at 0–100.")}</p>
      <p>{text("Trend: 15/55 (circa 27,27%), quota delle medie a 20, 50 e 200 sedute sotto il prezzo. Rischio: 15/55 (circa 27,27%), media di (100 − 2 × volatilità annualizzata su 20 chiusure) e (100 + 2 × drawdown massimo su 252 chiusure), ciascuno limitato a 0–100. Oscillazioni e perdite passate non garantiscono il rischio futuro.", "Trend: 15/55 (about 27.27%), share of 20-, 50- and 200-session averages below price. Risk: 15/55 (about 27.27%), average of (100 − 2 × annualized volatility over 20 closes) and (100 + 2 × maximum drawdown over 252 closes), each capped at 0–100. Past volatility and losses do not guarantee future risk.")}</p>
      <p>{text("Prezzi rettificati convertiti in EUR con cambi BCE alla seduta o precedente entro sette giorni. Benchmark indicativi: VT azioni, BND obbligazioni, GLD oro fisico; esposizioni e rischi possono differire. Le categorie ambigue e i dati insufficienti o vecchi oltre sette giorni sono esclusi. La classifica può confrontare attività con rischi diversi.", "Adjusted prices converted to EUR using ECB rates on the session or within the previous seven days. Illustrative benchmarks: VT equities, BND bonds, GLD physical gold; exposures and risks can differ. Ambiguous categories and insufficient data or data older than seven days are excluded. The ranking may compare assets with different risks.")}</p>
      <p>{text("RSI e volume relativo usano lo snapshot ETF fino all'ultima seduta comune; TER dai metadati Yahoo, quando disponibili. Non entrano nel punteggio. RSI non garantisce un rimbalzo e il volume non indica flussi.", "RSI and relative volume use the ETF snapshot through the latest common session; TER comes from Yahoo metadata when available. They do not enter the score. RSI does not guarantee a rebound and volume is not fund flow.")}</p>
    </details>
    {!combined && <p role="status">{text("Disponibile al termine dell'analisi stagionale.", "Available when the seasonal analysis finishes.")}</p>}
    {combined?.status === "loading" && <p role="status">{text("Calcolo della classifica combinata e verifica degli storici…", "Calculating the combined ranking and checking histories…")}</p>}
    {combined?.status === "cancelled" && <p role="status">{text("Analisi interrotta: classifica combinata non calcolata.", "Analysis cancelled: combined ranking not calculated.")}</p>}
    {combined?.status === "error" && <p className="error" role="alert">{text("Classifica combinata non disponibile", "Combined ranking unavailable")}: {combined.error}</p>}
    {combined?.status === "done" && <>
      {combined.excluded.length > 0 && <details className="combinedExcluded"><summary>{text("Dati non disponibili per la classifica combinata", "Data unavailable for the combined ranking")} ({combined.excluded.length})</summary>
        {combined.excluded.some((item) => item.code === "stale") && <p>{text("Per i dati non aggiornati, aggiorna gli archivi dei ticker interessati e dei benchmark, poi ripeti l'analisi. Le istruzioni sono nel README.", "For stale data, update the affected ticker and benchmark archives, then rerun the analysis. Instructions are in the README.")}</p>}
        <ul>{combined.excluded.map((item, index) => <li key={`${item.ticker}-${item.startDate || ""}-${index}`}><strong>{item.ticker}</strong>{item.startDate ? ` · ${item.startDate}` : ""}: {reasons[item.code] || item.code}{["exchange_rate", "request_failed"].includes(item.code) && item.detail !== item.code ? ` (${item.detail})` : ""}</li>)}</ul>
      </details>}
      {!ranked.length ? <p>{text("Nessun ETF con tutti i dati necessari. Consulta le esclusioni e lo stato dell'analisi.", "No ETF has all required data. Check the exclusions and analysis status.")}</p> : <>
        <div className="combinedFilters">
          <label>{text("RSI minimo", "Minimum RSI")}<input type="number" min="0" max="100" step="1" value={minRsi} onChange={(event) => { setMinRsi(event.target.value); setPage(1); }} /></label>
          <label>{text("TER massimo (%)", "Maximum TER (%)")}<input type="number" min="0" step="0.01" value={maxTer} onChange={(event) => { setMaxTer(event.target.value); setPage(1); }} /></label>
          {(minRsi !== "" || maxTer !== "") && <button type="button" className="button small" onClick={() => { setMinRsi(""); setMaxTer(""); setPage(1); }}>{text("Azzera filtri", "Clear filters")}</button>}
        </div>
        <p className="hint">{text("Con un filtro attivo, i valori mancanti per quel filtro sono esclusi. Ordinamento e punteggi non cambiano.", "An active filter excludes missing values for that filter. Ordering and scores do not change.")}</p>
        {!validFilters ? <p className="error" role="alert">{text("Inserisci RSI tra 0 e 100 e TER non negativo.", "Enter RSI between 0 and 100 and a non-negative TER.")}</p> : <>
          <p className="hint">{text("ETF visualizzabili", "Matching ETFs")}: {filtered.length} / {ranked.length}</p>
          {shown.length > 0 ? <div className="tableWrap combinedTableWrap" role="region" tabIndex={0} aria-label={text("Classifica combinata, scorri orizzontalmente", "Combined ranking, scroll horizontally")}>
            <Table className="miniTable combinedTable"><thead><tr>
              <th>#</th><th>{text("Strumento", "Instrument")}</th><th>{text("Punteggio", "Score")}</th>
              <th>{text("Forza relativa", "Relative strength")} · 45,45%</th>
              <th>Trend · 27,27%</th><th>{text("Rischio", "Risk")} · 27,27%</th><th>{text("Contesto", "Context")}</th>
            </tr></thead><tbody>{shown.map(({ row, context, score }, index) => {
              const ter = reportsByTicker.get(row.ticker)?.expenseRatio;
              return <tr key={row.ticker}>
                <td>{(currentPage - 1) * 20 + index + 1}</td>
                <td><strong>{row.ticker}</strong><br />{row.name || "–"}</td>
                <td><strong className="combinedScore">{number(score)} / 100</strong></td>
                <td>{number(context.scores.relative)} / 100</td>
                <td>{number(context.scores.trend)} / 100</td><td>{number(context.scores.risk)} / 100</td>
                <td><details><summary>{text("Metriche e fonti", "Metrics and sources")}</summary>
                  <p>{text("Benchmark", "Benchmark")}: {context.benchmark} · {context.startDate} → {context.date}<br />
                    {text("Differenza rendimento", "Return difference")}: {context.relative >= 0 ? "+" : ""}{context.relative.toFixed(2)} pp<br />
                    {text("Volatilità annualizzata", "Annualized volatility")}: {number(context.volatility)}% · {text("drawdown massimo", "maximum drawdown")}: {pct(context.drawdown)}<br />
                    RSI: {number(context.rsi)} · RVOL: {number(context.rvol)} · TER: {Number.isFinite(ter) ? `${ter.toFixed(2)}%` : "–"}<br />
                    {text("Snapshot ETF", "ETF snapshot")}: #{row.archive.id} · {row.archive.fetchedAt}<br />
                    {text("Snapshot benchmark", "Benchmark snapshot")}: #{context.benchmarkArchive.id} · {context.benchmarkArchive.fetchedAt}
                  </p>
                </details></td>
              </tr>;
            })}</tbody></Table>
          </div> : <p>{text("Nessun ETF corrisponde ai filtri.", "No ETFs match the filters.")}</p>}
          {pageCount > 1 && <nav className="tablePagination" aria-label={text("Pagine classifica combinata", "Combined ranking pages")}>
            <button type="button" className="button small" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{text("Precedente", "Previous")}</button>
            <span>{text("Pagina", "Page")} {currentPage} / {pageCount}</span>
            <button type="button" className="button small" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{text("Successiva", "Next")}</button>
          </nav>}
        </>}
      </>}
    </>}
  </section>;
}

function RegisteredMarketRankings({ registrations, loaded, error, notice, lang, onChange }) {
  const [states, setStates] = useState({});
  const text = (italian, english) => lang === "it" ? italian : english;

  async function verify(item) {
    setStates((current) => ({ ...current, [item.day]: { loading: true } }));
    try {
      const response = await fetch("/api/portfolio-rates", { cache: "no-store" });
      const fx = await response.json();
      if (!response.ok || !Array.isArray(fx.rates)) throw new Error(fx.error || `HTTP ${response.status}`);
      const remaining = item.ranked.filter(({ row }) => !Object.hasOwn(item.outcomes, row.ticker));
      const outcomes = {};
      const failures = [];
      let pending = 0;
      let cursor = 0;
      await Promise.all(Array.from({ length: Math.min(3, remaining.length) }, async () => {
        while (cursor < remaining.length) {
          const ticker = remaining[cursor++].row.ticker;
          try {
            const result = await fetch(`/api/history?ticker=${encodeURIComponent(ticker)}`, { cache: "no-store" });
            const history = await result.json();
            if (!result.ok) throw new Error(history.error || `HTTP ${result.status}`);
            if (history.ticker !== ticker) throw new Error("Ticker non corrispondente");
            const now = new Date();
            const outcome = marketRankingOutcome(history, fx.rates, item.day, now.toISOString().slice(0, 10), now.toISOString());
            if (outcome) outcomes[ticker] = outcome;
            else pending += 1;
          } catch (failure) {
            failures.push(`${ticker}: ${failure.message || String(failure)}`);
          }
        }
      }));
      if (Object.keys(outcomes).length) {
        const saved = await saveMarketRankingOutcomes(localStorage, navigator.locks, item, outcomes);
        onChange(saved);
      }
      setStates((current) => ({ ...current, [item.day]: { failures, pending, checked: Object.keys(outcomes).length } }));
    } catch (failure) {
      setStates((current) => ({ ...current, [item.day]: { error: failure.message || String(failure) } }));
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, rankings: registrations }, null, 2)], { type: "application/json" }));
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = "classifiche-registrate.json";
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  return <section className="seasonOverview">
    {notice && <p role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <details>
    <summary>{text("Registro prospettico classifiche", "Forward ranking registry")} ({registrations.length})</summary>
    <p className="hint">{text("Prima classifica completa del giorno UTC, salvata automaticamente prima dei filtri della tabella, con versione, universo, punteggi ed esclusioni. Le successive non sostituiscono la prima. Solo questo browser: i dati sono modificabili e non provano la data; esporta una copia esterna. Il registro non modifica la formula.", "The first completed ranking of each UTC day is saved automatically before table filters, with version, universe, scores and exclusions. Later rankings do not replace it. Browser-only data can be edited and do not prove the date; export an external copy. The registry does not change the formula.")}</p>
    <p className="hint">{text("La verifica usa la prima chiusura rettificata successiva alla registrazione e l'ultima entro 30 giorni di calendario da quella seduta, convertite in EUR; costi e imposte esclusi. Le sedute possono variare tra ETF. Sono necessari archivi aggiornati dopo la finestra e cambi BCE disponibili.", "Verification uses the first adjusted close after registration and the last within 30 calendar days of that session, converted to EUR; costs and taxes excluded. Sessions may differ between ETFs. Archives updated after the window and ECB rates are required.")}</p>
    {!loaded && <p role="status">{text("Registro non disponibile.", "Registry unavailable.")}</p>}
    {registrations.length > 0 && <button type="button" className="button small" onClick={download}>{text("Esporta registro JSON", "Export registry JSON")}</button>}
    {[...registrations].reverse().map((item) => {
      const state = states[item.day];
      const due = Date.now() >= parseCalendarDate(item.day) + 32 * 86400000;
      const outcomes = Object.values(item.outcomes);
      return <details key={item.day} className="combinedExcluded">
        <summary>{item.day} · {item.version} · {item.scope} · {item.ranked.length} ETF · {Object.keys(item.outcomes).length} {text("esiti", "outcomes")}</summary>
        <p>{text("Registrata", "Registered")}: {item.registeredAt} · {text("Universo richiesto", "Requested universe")}: {item.tickers.length} · {text("Esclusi", "Excluded")}: {item.excluded.length}</p>
        {outcomes.length > 0 && <p>{text("Finestre positive in EUR", "Positive EUR windows")}: {outcomes.filter((outcome) => outcome.returnEur > 0).length} / {outcomes.length} · {text("esiti disponibili", "available outcomes")}: {outcomes.length} / {item.ranked.length}</p>}
        <button type="button" className="button small" disabled={!due || state?.loading || Object.keys(item.outcomes).length === item.ranked.length} onClick={() => verify(item)}>
          {state?.loading ? text("Verifica in corso…", "Checking…") : text("Verifica esiti disponibili", "Check available outcomes")}
        </button>
        {state?.error && <p className="error" role="alert">{state.error}</p>}
        {state?.failures?.length > 0 && <p className="error" role="alert">{state.failures.join("; ")}</p>}
        {state && !state.loading && !state.error && <p role="status">{text("Nuovi esiti", "New outcomes")}: {state.checked} · {text("non ancora conclusi", "not yet completed")}: {state.pending}</p>}
        <ol>{item.ranked.map(({ row, score }) => {
          const outcome = item.outcomes[row.ticker];
          return <li key={row.ticker}><strong>{row.ticker}</strong> · {score.toFixed(1)} / 100 {outcome
            ? `· ${outcome.entryDate} → ${outcome.exitDate} · EUR ${pct(outcome.returnEur)}`
            : `· ${text("esito non disponibile", "outcome unavailable")}`}</li>;
        })}</ol>
        {item.excluded.length > 0 && <details><summary>{text("Ticker esclusi", "Excluded tickers")}</summary><ul>{item.excluded.map((entry) => <li key={entry.ticker}>{entry.ticker}: {entry.code} {entry.detail && entry.detail !== entry.code ? `(${entry.detail})` : ""}</li>)}</ul></details>}
      </details>;
    })}
    </details>
  </section>;
}

function RegisteredSelections({ registrations, loaded, error, lang, onSaveOutcome }) {
  const [results, setResults] = useState({});
  const [downloadError, setDownloadError] = useState("");
  const [checkingAll, setCheckingAll] = useState(false);
  const autoStarted = useRef(false);
  const checkingRef = useRef(false);
  const text = (italian, english) => lang === "it" ? italian : english;
  const wins = registrations.filter((item) => item.outcome && item.outcome.returnPct > 0).length;
  const losses = registrations.filter((item) => item.outcome && item.outcome.returnPct <= 0).length;
  const due = registrations.filter((item) => !item.outcome && item.endDate < futureDate(0)).length;
  const pending = registrations.length - wins - losses - due;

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
      const params = new URLSearchParams({ ticker: item.ticker, start: item.startDate, end: item.endDate, costPct: String(item.parameters?.costPct ?? 0) });
      const response = await fetch(`/api/seasonality-registration?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      onSaveOutcome(item, index, data);
      setResults((current) => ({ ...current, [index]: {} }));
    } catch (e) {
      setResults((current) => ({ ...current, [index]: { error: e.message || String(e) } }));
    }
  }

  async function verifyDue() {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setCheckingAll(true);
    try {
      for (let index = 0; index < registrations.length; index += 1) {
        const item = registrations[index];
        if (!item.outcome && item.endDate < futureDate(0)) await verify(item, index);
      }
    } finally {
      checkingRef.current = false;
      setCheckingAll(false);
    }
  }

  useEffect(() => {
    if (!loaded || autoStarted.current) return;
    autoStarted.current = true;
    void verifyDue();
  }, [loaded]);

  const failed = Object.values(results).filter((result) => result.error).length;
  return <details className="dataStatus">
    <summary>{text("Finestre registrate", "Registered windows")} ({registrations.length}){checkingAll ? ` · ${text("verifica automatica in corso", "automatic check in progress")}` : failed ? ` · ${failed} ${text("verifiche non riuscite", "checks failed")}` : ""}</summary>
    <p className="hint">{text("All'apertura vengono controllate una volta le finestre scadute. Se l'archivio è precedente alla scadenza, aggiorna i prezzi e riprova.", "Completed windows are checked once on opening. If the archive predates the end date, update prices and retry.")}</p>
    <p className="hint">{text("Salvataggio solo in questo browser, modificabile o eliminabile: non prova la data né garantisce un test cieco. Esporta la selezione prima dell'ingresso e conserva una copia esterna. Gli esiti usano chiusure rettificate e il costo stimato registrato; tasse escluse. Le registrazioni precedenti senza costo usano zero. Ogni registrazione conta separatamente, anche se duplicata; zero è un insuccesso.", "Stored only in this browser and editable or removable: it does not prove the date or guarantee a blind test. Export the selection before entry and keep an external copy. Outcomes use adjusted closes and the registered estimated cost, excluding taxes. Older registrations without a cost use zero. Every registration counts separately, including duplicates; zero is a failure.")}</p>
    {(error || downloadError) && <p className="error" role="alert">{error || downloadError}</p>}
    {registrations.length > 0 && <p>{text("Riuscite", "Wins")}: {wins} · {text("Fallite o nulle", "Losses or flat")}: {losses} · {text("Scadute da verificare", "Completed, unchecked")}: {due} · {text("In corso o future", "Current or future")}: {pending}</p>}
    {registrations.length > 0 && <button type="button" className="button small" onClick={download}>{text("Esporta registrazioni JSON", "Export registrations JSON")}</button>}
    {due > 0 && <button type="button" className="button small" disabled={checkingAll} onClick={verifyDue}>{checkingAll ? text("Verifica…", "Checking…") : text("Verifica tutte le scadute", "Check all completed")}</button>}
    <ul>{registrations.map((item, index) => {
      const result = results[index];
      return <li key={`${item.ticker}-${item.registeredAt}-${index}`}><strong>{item.ticker}</strong> · {item.startDate} → {item.endDate} · {text("registrato", "registered")} {item.registeredAt}
        {" "}<button type="button" className="button small" disabled={item.endDate >= futureDate(0) || result?.loading || checkingAll} onClick={() => verify(item, index)}>{result?.loading ? text("Verifica…", "Checking…") : text("Verifica risultato", "Check result")}</button>
        {item.outcome && <span> · {item.outcome.entryDate} → {item.outcome.exitDate}: <strong>{pct(item.outcome.returnPct)}</strong> · {text("verificato", "checked")} {item.outcome.checkedAt} · {text("quotazioni escluse", "excluded quotes")}: {item.outcome.missingAdjusted}{item.outcome.archive && ` · snapshot #${item.outcome.archive.id} (${item.outcome.archive.fetchedAt})`}</span>}
        {result?.error && <span className="error" role="alert"> · {result.error}</span>}
      </li>;
    })}</ul>
  </details>;
}

function ResearchOverview({ item, lang, splitYear, mode }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const verification = item.comparison;
  const rate = (value) => value == null ? "–" : `${value.toFixed(1)}%`;
  return <section className="seasonOverview">
    <h2>{mode === "exact" ? text("Riepilogo del periodo", "Period summary") : text("Prima zona in classifica", "Top ranked zone")} · {item.ticker}</h2>
    <p className="seasonOverviewDates">{item.zoneStart} → {item.zoneEnd}</p>
    <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate}. {text("Date indicative, non sedute garantite; scelta fino al", "Indicative dates, not guaranteed sessions; selection through")} {splitYear}.</p>
    <div className="seasonOverviewGrid">
      <div><strong>{item.ranking.toFixed(1)}/100</strong><span>{text("punteggio della scelta", "selection score")}</span></div>
      <div><strong>{rate(item.selection.successRate)}</strong><span>{text("successo nella scelta", "selection wins")} · N {item.selection.samples}</span></div>
      <div><strong>{pct(item.selection.median)}</strong><span>{text("mediana della scelta", "selection median")}</span></div>
      <div><strong>{pct(item.selection.worst)}</strong><span>{text("peggiore nella scelta", "worst selection")}</span></div>
      <div><strong>{item.admission.advantage.toFixed(3)} pp</strong><span>{text("vantaggio medio per seduta", "average advantage per session")}</span></div>
      <div><strong>{item.stability.stable}/{item.stability.valid}</strong><span>{text("varianti stabili", "stable variants")}</span></div>
      <div><strong>{rate(verification.successRate)}</strong><span>{text("esito verifica", "verification outcome")} {verification.firstYear}–{verification.lastYear} · N {verification.samples}</span></div>
      <div><strong>{pct(verification.median)}</strong><span>{text("mediana verifica", "verification median")}</span></div>
    </div>
    <p><strong className="seasonRating yellow">● {researchAssessment(item, lang)}</strong> · {text("Non è una probabilità né un test contro il caso.", "Not a probability or a test against chance.")}</p>
    <p className="hint">{!verification.complete || !verification.available ? `${text("Verifica incompleta o con meno di cinque osservazioni.", "Verification incomplete or with fewer than five observations.")} ` : ""}{text("Verifica senza filtri regime/trend, solo descrittiva e fuori dalla classifica. Se usata per cambiare le scelte, non è più indipendente.", "Unfiltered verification is descriptive and excluded from ranking. It is no longer independent if used to change choices.")}</p>
    <ResearchYearStrip item={item} lang={lang} />
  </section>;
}

function ResearchRangeSensitivity({ item, lang, state, onSensitivity }) {
  if (!item.snapshotId) return null;
  const text = (italian, english) => lang === "it" ? italian : english;
  const sensitivity = item.sensitivity;
  const pp = (value) => value == null ? "–" : `${value >= 0 ? "+" : ""}${value.toFixed(3)} pp/${text("seduta", "session")}`;
  return <details>
    <summary>{text("Sensibilità dell'intervallo di ricerca", "Search range sensitivity")}{sensitivity ? ` · ${text("ammessa in", "admitted in")} ${sensitivity.admitted}/6 · ${text("vantaggio", "advantage")} ${pp(sensitivity.minAdvantage)} → ${pp(sensitivity.maxAdvantage)}` : ""}</summary>
    <p className="hint">{text("Dal e Al traslati insieme di 1–3 giorni; ricerca ripetuta con gli stessi criteri e prezzi. Una zona corrisponde se si sovrappone alla zona originaria. Il minimo e massimo includono anche le varianti non ammesse con vantaggio disponibile. Non modifica la classifica.", "Both search bounds shifted together by 1–3 days; search repeated with the same criteria and prices. A zone matches if it overlaps the original zone. The range includes rejected variants with available advantage. It does not change ranking.")}</p>
    {!sensitivity && <button type="button" className="button small" onClick={onSensitivity} disabled={state?.loading}>{state?.loading ? text("Calcolo…", "Calculating…") : text("Calcola sensibilità", "Calculate sensitivity")}</button>}
    {state?.error && <p className="error" role="alert">{state.error}</p>}
    {sensitivity && <div className="tableWrap"><Table className="miniTable"><thead><tr><th>{text("Spostamento", "Shift")}</th><th>{text("Intervallo", "Range")}</th><th>{text("Esito e motivo", "Outcome and reason")}</th><th>{text("Finestra rappresentativa", "Representative window")}</th><th>{text("Vantaggio", "Advantage")}</th><th>{text("Successo scelta", "Selection wins")}</th></tr></thead><tbody>
      {sensitivity.variants.map((variant) => <tr key={variant.shift}><td>{variant.shift > 0 ? "+" : ""}{variant.shift} {text("gg", "days")}</td><td>{variant.from} → {variant.to}</td><td>{variant.admitted ? text("Ammessa", "Admitted") : variant.reasons.map((reason) => researchAdmissionReason(reason, lang)).join("; ")}</td><td>{variant.startDate ? `${variant.startDate} → ${variant.endDate}` : "–"}</td><td>{pp(variant.advantage)}</td><td>{variant.successRate == null ? "–" : `${variant.successRate.toFixed(1)}% · N ${variant.samples}`}</td></tr>)}
    </tbody></Table></div>}
  </details>;
}

function ResearchYearStrip({ item, lang }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const statusLabels = {
    missing: text("quotazioni mancanti", "missing quotes"),
    omitted: text("osservazione omessa dal campione", "observation omitted from sample"),
    duplicate: text("osservazioni duplicate", "duplicate observations"),
    misassigned: text("anno attribuito al periodo errato", "year assigned to wrong period"),
    filtered: text("escluso dai filtri regime o trend", "excluded by regime or trend filter"),
    filter_unknown: text("regime o trend non disponibile", "regime or trend unavailable"),
    before_inception: text("finestra precedente al lancio del fondo", "window before fund inception"),
    outside_history: text("fuori dallo storico acquisito", "outside fetched history"),
    calendar: text("data non valida in questo anno", "invalid date in this year"),
    future: text("anno non completato", "year not completed"),
  };
  const benchmark = item.benchmarkComparison;
  const paired = new Map(benchmark.observations.map((observation) => [`${observation.entryDate}:${observation.exitDate}`, observation]));
  const years = item.yearAudit.years.filter((year) => year.year <= item.yearAudit.lastCompleted).slice(-20);
  const unavailable = years.filter((year) => year.status !== "available");
  return <div className="seasonYears">
    <h3>{text("Rendimenti per anno di uscita", "Returns by exit year")}</h3>
    <p className="hint">{text("Ultimi 20 anni completati: grigio significa dati non disponibili o esclusi dai filtri; lo zero non è un successo.", "Last 20 completed years: gray means unavailable data or excluded by filters; zero is not a win.")}</p>
    {item.yearAudit.warnings.length > 0 && <p className="error" role="alert">{text("Controllo anni", "Year audit")}: {item.yearAudit.warnings.map((year) => `${year.year} (${statusLabels[year.status]})`).join("; ")}.</p>}
    <div className="seasonYearGrid">{years.map((year) => {
      const observation = year.observation;
      const pair = observation ? paired.get(`${observation.entryDate}:${observation.exitDate}`) : null;
      const spy = pair?.benchmarkReturn == null ? text("SPY non disponibile sulle stesse sedute", "SPY unavailable on matching sessions") : `SPY ${pct(pair.benchmarkReturn)} · ${text("differenza", "difference")} ${pair.excessReturn >= 0 ? "+" : ""}${pair.excessReturn.toFixed(2)} pp`;
      const details = observation && year.status === "available" ? `${year.year}: ${pct(observation.returnPct)} · ${observation.entryDate} → ${observation.exitDate} · ${spy}` : `${year.year}: ${statusLabels[year.status]}`;
      return <div key={year.year} className={`seasonYearCell ${observation && year.status === "available" ? cls(observation.returnPct) : "muted"}`} role="img" title={details} aria-label={details}>
        <strong>{year.year}</strong><span>{observation && year.status === "available" ? pct(observation.returnPct) : "–"}</span>
      </div>;
    })}</div>
    {unavailable.length > 0 && <p className="hint">{text("Anni grigi", "Gray years")}: {[...new Set(unavailable.map((year) => year.status))].map((status) => `${unavailable.filter((year) => year.status === status).map((year) => year.year).join(", ")}: ${statusLabels[status]}`).join("; ")}.</p>}
    <p className="hint">{text("SPY sulle stesse sedute, storico filtrato", "SPY on matching sessions, filtered history")}: {benchmark.samples}/{benchmark.total} {text("coppie", "pairs")} · {text("media ETF", "ETF average")} {pct(benchmark.etfAverage)} · {text("media SPY", "SPY average")} {pct(benchmark.benchmarkAverage)} · {text("differenza media", "average difference")} {benchmark.excessAverage == null ? "–" : `${benchmark.excessAverage >= 0 ? "+" : ""}${benchmark.excessAverage.toFixed(2)} pp`} · {text("ETF superiore", "ETF outperformed")} {benchmark.outperformRate == null ? "–" : `${benchmark.outperformRate.toFixed(1)}%`}. {text("Stesso costo stimato per ETF e SPY; cambio e tasse esclusi.", "Same estimated cost for ETF and SPY; currency conversion and taxes excluded.")}</p>
    <details><summary>{text("Confronto annuale con SPY", "Annual comparison with SPY")}</summary><div className="tableWrap"><Table className="miniTable"><thead><tr><th>{text("Anno uscita", "Exit year")}</th><th>{text("Sedute ETF e SPY", "ETF and SPY sessions")}</th><th>ETF</th><th>SPY</th><th>{text("Differenza", "Difference")}</th></tr></thead><tbody>{years.filter((year) => year.status === "available").map((year) => {
      const observation = year.observation;
      const pair = paired.get(`${observation.entryDate}:${observation.exitDate}`);
      return <tr key={year.year}><td>{year.year}</td><td>{observation.entryDate} → {observation.exitDate}</td><td>{pct(observation.returnPct)}</td><td>{pct(pair?.benchmarkReturn)}</td><td>{pair?.excessReturn == null ? "–" : `${pair.excessReturn >= 0 ? "+" : ""}${pair.excessReturn.toFixed(2)} pp`}</td></tr>;
    })}</tbody></Table></div></details>
  </div>;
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

function WalkForwardResults({ reports, lang }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  return <section className="seasonOverview">
    <h2>Walk-forward</h2>
    <p className="hint">{text("Ogni anno la scelta usa uno storico progressivo, a partire al massimo da 29 anni prima del primo anno di scelta e non prima dell'anno successivo alla prima quotazione. Servono almeno 10 anni e 5 casi filtrati. La ricerca usa copertura, successo e media iniziali, poi il punteggio storico; non usa i filtri di confronto o stabilità della classifica principale. Per intervalli a cavallo d'anno la scelta termina due anni prima dell'uscita. Regime e trend richiedono la chiusura di ingresso e non garantiscono eseguibilità. Risultati già osservati non sono una verifica indipendente.", "Each year selection uses expanding history, starting no earlier than 29 years before the initial cutoff or the year after the first quote. At least 10 years and 5 filtered cases are required. Search uses initial coverage, win rate and average thresholds, then the historical score; it does not use the main ranking's comparison or stability filters. For cross-year ranges, selection ends two years before exit. Regime and trend require the entry close and do not guarantee executability. Previously observed results are not an independent test.")}</p>
    <p className="hint">{text("Nessuna selezione o verifica assente rende il rendimento cumulato non disponibile. Campioni piccoli e scelta ripetuta possono produrre risultati casuali.", "No selection or a missing check makes cumulative return unavailable. Small samples and repeated selection can produce chance results.")}</p>
    {reports.filter((report) => report.walkForward).map((report) => {
      const result = report.walkForward;
      return <details key={report.ticker}><summary>{report.ticker} · {text("casi verificati", "checked cases")} {result.samples}/{result.years.length} · {text("successo", "wins")} {result.successRate == null ? "–" : `${result.successRate.toFixed(1)}%`} · {text("cumulato", "cumulative")} {pct(result.cumulativePct)}</summary>
        <p>{text("Storico di scelta dal", "Training history from")} {result.trainingStartYear}</p>
        <div className="tableWrap"><Table className="miniTable"><thead><tr><th>{text("Anno uscita", "Exit year")}</th><th>{text("Scelta fino al", "Training through")}</th><th>{text("Casi nella scelta", "Training samples")}</th><th>{text("Finestra e sedute", "Window and sessions")}</th><th>{text("Esito netto stimato", "Estimated net result")}</th></tr></thead><tbody>
          {result.years.map((item) => <tr key={item.year}><td>{item.year}</td><td>{item.trainingYear}</td><td>{item.trainingSamples ?? "–"}</td><td>{item.startDate ? `${item.startDate.slice(5)} → ${item.endDate.slice(5)}${item.entryDate ? ` · ${item.entryDate} → ${item.exitDate}` : ""}` : "–"}</td><td>{item.reason === "no_selection" ? text("Nessuna finestra selezionata", "No window selected") : item.reason === "missing" ? text("Dati mancanti o filtri non soddisfatti", "Missing data or filters not met") : pct(item.returnPct)}</td></tr>)}
        </tbody></Table></div></details>;
    })}
  </section>;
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
    <p className="hint">{lang === "it" ? "Solo finestre rappresentative ammesse. L'intensità segue la posizione relativa nella classifica (punteggio, poi perdita peggiore nella scelta), non è una probabilità. Le date non garantiscono sedute." : "Admitted representative windows only. Intensity follows relative rank (score, then worst selection return), not probability. Dates are not guaranteed sessions."}</p>
    <ResearchPagination lang={lang} unit={lang === "it" ? "ETF per pagina" : "ETFs per page"} page={page} pageSize={pageSize} pageCount={pageCount} total={tickers.length} shown={pageTickers.length} onPage={setPage} onSize={(size) => { setPageSize(size); setPage(1); }} />
    <div className="seasonTimelineAxis"><span aria-hidden="true" /><div className="seasonTimelineDates">{ticks.map((offset, index) => <time className={ticks.length === 5 && (index === 1 || index === 3) ? "seasonTimelineIntermediate" : undefined} style={{ left: `${offset / Math.max(1, total - 1) * 100}%` }} dateTime={dateAt(offset)} key={offset}>{displayDate(dateAt(offset), true)}</time>)}</div></div>
    <div className={pageSize === 0 ? "seasonResearchScroll" : undefined} tabIndex={pageSize === 0 ? 0 : undefined} role={pageSize === 0 ? "region" : undefined} aria-label={pageSize === 0 ? (lang === "it" ? "Mappa di tutti gli ETF" : "Map of all ETFs") : undefined}>
    {pageTickers.map((ticker) => {
      const windows = rows.filter((item) => item.ticker === ticker && item.ranking != null)
        .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
      const { segments, zones } = buildResearchTimeline(windows.map((window) => ({ ...window, ranking: (rows.length - rows.indexOf(window)) * 100 / rows.length })), start, end);
      const description = zones.map((zone) => `${dateAt(zone.start)}–${dateAt(zone.end - 1)}`).join(", ");
      return <div className="seasonTimelineRow" key={ticker}>
        <strong>{ticker}</strong>
        <div className="seasonTimelineContent">
          <div className="seasonTimelineTrack" role="img" aria-label={`${ticker}: ${description || (lang === "it" ? "storico insufficiente" : "insufficient history")}`}>{segments.map((segment) => <span key={segment.start} style={{ left: `${segment.start / total * 100}%`, width: `${(segment.end - segment.start) / total * 100}%`, opacity: 0.3 + segment.value / 100 * 0.7 }} />)}</div>
          <div className="seasonTimelineInfo">
            <div>{lang === "it" ? "Zone:" : "Zones:"} {zones.length ? zones.map((zone, index) => <span className="seasonTimelineZone" key={zone.start}>{index > 0 && " · "}<time dateTime={dateAt(zone.start)}>{displayDate(dateAt(zone.start))}</time> → <time dateTime={dateAt(zone.end - 1)}>{displayDate(dateAt(zone.end - 1))}</time></span>) : (lang === "it" ? "storico insufficiente" : "insufficient history")}</div>
            {windows.length > 0 && <details className="seasonTimelineDetails"><summary>{windows.length} {lang === "it" ? (windows.length === 1 ? "finestra" : "finestre") : (windows.length === 1 ? "window" : "windows")} · {ticker}</summary><ul>{windows.map((window) => <li key={`${window.startDate}-${window.endDate}`}><time dateTime={window.startDate}>{displayDate(window.startDate)}</time> → <time dateTime={window.endDate}>{displayDate(window.endDate)}</time> · {lang === "it" ? "posizione" : "rank"} {rows.indexOf(window) + 1} · {lang === "it" ? "punteggio" : "score"} {window.ranking.toFixed(1)}/100 · {lang === "it" ? "peggiore nella scelta" : "worst selection"} {pct(window.selection.worst)}</li>)}</ul></details>}
          </div>
        </div>
      </div>;
    })}
    </div>
  </section>;
}

function ResearchResult({ item, lang, onHistory, onRegister, sensitivityState, onSensitivity, permutationState, onPermutation, onCancelPermutation }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const rate = (value) => value == null ? "–" : `${value.toFixed(1)}%`;
  const categories = researchCategories(item.ticker);
  const notice = researchNotice(item.ticker, lang);
  const summaries = [
    [text("Scelta", "Selection"), item.selection, text("fino alla separazione", "through cutoff")],
    [text("Esito verifica, senza filtri", "Verification outcome, unfiltered"), item.comparison, `${item.comparison.firstYear}–${item.comparison.lastYear}`],
  ];
  return (
    <article className="seasonResult">
      <div className="seasonResultTop"><div><strong>{item.ticker}</strong>{item.name && item.name !== item.ticker ? ` — ${item.name}` : ""} · {text("zona", "zone")} {item.zoneStart} → {item.zoneEnd}</div><strong>{item.ranking.toFixed(1)}/100</strong></div>
      <p className="hint">{text("Finestra rappresentativa", "Representative window")}: {item.startDate} → {item.endDate} · {item.durationDays} {text("giorni", "days")} · {item.zoneWindows} {text("candidate nella zona", "candidates in zone")}, {item.zoneAdmitted} {text("ammesse", "admitted")}. {text("La zona unisce le candidate: le statistiche valgono solo per la finestra rappresentativa.", "The zone merges candidates: statistics apply only to the representative window.")}</p>
      <p><strong className="seasonRating yellow">● {researchAssessment(item, lang)}</strong> · {text("stabilità", "stability")} {item.stability.stable}/{item.stability.valid} · {text("vantaggio medio per seduta", "average advantage per session")} {item.admission.advantage.toFixed(3)} pp</p>
      <p className="hint">{text("Categorie indicative del catalogo", "Indicative catalog categories")}: {categories.length ? categories.map((category) => categoryLabel(category, lang)).join(" · ") : text("non disponibili", "unavailable")}</p>
      {notice && <p className="seasonResearchNotice">{notice.text} <a href={notice.source} target="_blank" rel="noreferrer">{text("Fonte", "Source")}</a></p>}
      <div className="seasonPeriodGrid">{summaries.map(([label, stats, period]) => <div key={label}><strong>{label}</strong><small>{period}</small><span>{rate(stats.successRate)} · N {stats.samples}</span><span>{text("Media", "Average")} {pct(stats.average)} · {text("mediana", "median")} {pct(stats.median)}</span><small>{text("Peggiore", "Worst")} {pct(stats.worst)}</small></div>)}</div>
      <p className="hint">{text("Orizzonti della scelta", "Selection horizons")}: {RESEARCH_YEARS.map((years) => item.periods[years].sufficient ? `${years}: ${text("dati sufficienti", "sufficient data")}` : `${text("non verificabile su", "not verifiable over")} ${years} ${text("anni", "years")}`).join(" · ")}. {text("Un controllo disponibile non garantisce robustezza futura.", "An available check does not guarantee future robustness.")}</p>
      <p className="hint">{!item.comparison.complete || !item.comparison.available ? `${text("Verifica incompleta o con meno di cinque osservazioni.", "Verification incomplete or with fewer than five observations.")} ` : ""}{text("Verifica esclusa da scelta e classifica; osservare questi risultati e modificare l'algoritmo compromette l'indipendenza.", "Verification is excluded from selection and ranking; inspecting these outcomes and changing the algorithm compromises independence.")}</p>
      <ResearchPermutation state={permutationState} onRun={onPermutation} onCancel={onCancelPermutation} lang={lang} />
      <ResearchAnnualCurve ticker={item.ticker} snapshotId={item.snapshotId} startDate={item.startDate} endDate={item.endDate} lang={lang} />
      <ResearchRangeSensitivity item={item} lang={lang} state={sensitivityState} onSensitivity={onSensitivity} />
      <ResearchYearStrip item={item} lang={lang} />
      <button type="button" className="button small" onClick={onRegister}>{text("Registra questa finestra", "Register this window")}</button>
      <details><summary>{text("Statistiche e risultati anno per anno", "Statistics and year-by-year results")}</summary>
        <p className="hint">{text("Storico disponibile", "Available history")}: {item.firstPriceDate} → {item.lastPriceDate} · {text("archivio ETF", "ETF archive")} #{item.archive?.id} ({new Date(item.fetchedAt).toLocaleString(lang)}) · SPY {item.benchmarkArchive ? `#${item.benchmarkArchive.id} (${new Date(item.benchmarkArchive.fetchedAt).toLocaleString(lang)})` : text("non disponibile", "unavailable")}. {text("I dati restano invariati fino all'aggiornamento esplicito.", "Data remains unchanged until explicitly updated.")}</p>
        <p className="hint">{text("Confronto nella scelta", "Selection comparison")}: {item.baseline.years} {text("anni confrontabili", "matched years")} · {text("finestra", "window")} {item.baseline.windowDaily?.toFixed(3) ?? "–"}%/{text("seduta", "session")} · {text("resto dell'anno", "rest of year")} {item.baseline.restDaily?.toFixed(3) ?? "–"}%/{text("seduta", "session")}. {text("Contesto attuale descrittivo", "Descriptive current context")}: SPY {item.currentContext.regime || "–"} ({item.currentContext.benchmarkDate || "–"}) · trend ETF {item.currentContext.trend || "–"} ({item.currentContext.priceDate || "–"}).</p>
        <p className="hint">{text("Le curve e le osservazioni sotto riguardano il campione di scelta, anche fuori dai filtri; il dettaglio dei singoli periodi è nell'Excel.", "The curves and observations below cover the selection sample, including observations outside the filters; individual-period details are in Excel.")}</p>
        <details><summary>{text("Confronto delle curve annuali", "Compare yearly curves")}</summary><p className="hint">{text("Tutti gli anni disponibili, anche fuori dai filtri. Ogni linea parte da 0% alla prima seduta disponibile; asse orizzontale: giorni dalla data iniziale prevista. Le sedute mancanti sono collegate, non stimate.", "All available years, including those outside the filters. Each line starts at 0% on its first available session; horizontal axis: days from the scheduled start. Missing sessions are connected, not estimated.")}</p><ResearchPaths observations={item.observations} duration={item.durationDays} lang={lang} /></details>
        <details><summary>{text("Grafico dei rendimenti annuali", "Chart of yearly returns")}</summary><p className="hint">{text("Tutti i campioni disponibili, inclusi quelli fuori dal regime selezionato. Le barre negative sono a sinistra dello zero.", "All available samples, including those outside the selected regime. Negative bars are to the left of zero.")}</p><YearlyChart observations={item.observations} /></details>
        <div className="tableWrap"><Table className="miniTable"><thead><tr><th>{text("Anno iniziale", "Start year")}</th><th>{text("Ingresso", "Entry")}</th><th>{text("Uscita", "Exit")}</th><th>{text("Rendimento", "Return")}</th><th>{text("Regime", "Regime")}</th><th>{text("Trend precedente (20 sedute)", "Prior trend (20 sessions)")}</th></tr></thead><tbody>{item.observations.map((observation) => <tr key={observation.year}><td>{observation.year}</td><td>{observation.entryDate}</td><td>{observation.exitDate}</td><td>{pct(observation.returnPct)}</td><td>{observation.regime || text("sconosciuto", "unknown")}</td><td>{pct(observation.priorReturn)}</td></tr>)}</tbody></Table></div>
        <button type="button" className="button small" onClick={onHistory}>{text("Analisi giornaliera e mensile", "Daily and monthly analysis")}</button>
      </details>
    </article>
  );
}

function ResearchPermutation({ state, onRun, onCancel, lang }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  return <details>
    <summary>{text("Test di permutazione per questo ETF", "Permutation test for this ETF")}</summary>
    <p className="hint">{text("Confronta il miglior punteggio dell'intera ricerca di questo ETF con 1.000 ricerche su rendimenti ruotati. Non è un p-value specifico di questa zona e non corregge la scelta fra ETF. Il calcolo può richiedere molto tempo e non modifica la classifica.", "Compares the best score from the entire search for this ETF with 1,000 searches on rotated returns. This is not a zone-specific p-value and does not correct selection between ETFs. Calculation may take a long time and does not change ranking.")}</p>
    {!state?.loading && <button type="button" className="button small" onClick={onRun}>{state?.result ? text("Ripeti test", "Repeat test") : text("Avvia 1.000 permutazioni", "Run 1,000 permutations")}</button>}
    {state?.loading && <p role="status">{text("Permutazioni", "Permutations")}: {state.completed}/{state.total ?? 1000} · <button type="button" className="button small" onClick={onCancel}>{text("Interrompi", "Cancel")}</button></p>}
    {state?.cancelled && <p>{text("Test interrotto.", "Test cancelled.")}</p>}
    {state?.error && <p className="error" role="alert">{state.error}</p>}
    {state?.result && <p><strong>p = {state.result.pValue.toFixed(4)}</strong> · {state.result.extreme}/{state.result.iterations} {text("punteggi simulati almeno pari al reale", "simulated scores at least as high as observed")} · {text("migliore finestra", "best window")} {state.result.startDate} → {state.result.endDate} ({state.result.bestScore.toFixed(1)}/100). {text("Non è la probabilità che la strategia funzioni.", "This is not the probability that the strategy works.")}</p>}
  </details>;
}

function ResearchAnnualCurve({ ticker, snapshotId, startDate, endDate, lang }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const [data, setData] = useState(null);
  const [detrend, setDetrend] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const curve = useMemo(() => data ? researchAnnualCurve(data.history, data.options.referenceYear, detrend) : null, [data, detrend]);
  async function load() {
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ ticker, training: snapshotId });
      const response = await fetch(`/api/seasonality-research?${query}`, { signal: controller.signal, cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
      setData(result);
    } catch (failure) {
      if (failure.name !== "AbortError") setError(failure.message || String(failure));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  const values = curve?.years.flatMap((year) => year.points.map((point) => point.returnPct)) ?? [];
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  const padding = Math.max((maximum - minimum) * 0.1, 1);
  const low = minimum - padding;
  const high = maximum + padding;
  const x = (day) => 55 + day / 365 * 710;
  const y = (value) => 20 + (high - value) / (high - low) * 260;
  const calendarDay = (date) => {
    const [, month, day] = date.split("-").map(Number);
    return (Date.UTC(2001, month - 1, day) - Date.UTC(2001, 0, 1)) / 86400000;
  };
  const start = calendarDay(startDate);
  const end = calendarDay(endDate) + 1;
  const duration = (parseCalendarDate(endDate) - parseCalendarDate(startDate)) / 86400000;
  const intervals = duration >= 365 ? [[0, 365]] : start < end ? [[start, end]] : [[start, 365], [0, end]];
  return <details>
    <summary>{text("Curva stagionale media annuale", "Average annual seasonal curve")}</summary>
    <p className="hint">{text("Solo anni completi della scelta (massimo 30), senza filtri regime/trend né costi. I rendimenti logaritmici sono assegnati alla seduta di chiusura; giorni senza seduta valgono zero, il 29 febbraio è sommato al 1° marzo. La linea marcata è la media giornaliera cumulata, le linee sottili sono i singoli anni; l'area evidenzia la finestra rappresentativa. Il detrending sottrae a ogni giorno 1/365 del rendimento logaritmico annuale di ciascun anno.", "Complete selection years only (up to 30), without regime/trend filters or costs. Log returns are assigned to the closing session; non-trading days are zero and February 29 is added to March 1. The bold line is the cumulative daily mean, thin lines are individual years; shading marks the representative window. Detrending subtracts 1/365 of each year's annual log return from each day.")}</p>
    {!data && <button type="button" className="button small" onClick={load} disabled={loading}>{loading ? text("Caricamento…", "Loading…") : text("Mostra curva", "Show curve")}</button>}
    {error && <p className="error" role="alert">{error}</p>}
    {data && <label className="checkField"><input type="checkbox" checked={detrend} onChange={(event) => setDetrend(event.target.checked)} /> {text("Rimuovi trend annuale", "Remove annual trend")}</label>}
    {curve && !curve.years.length && <p>{text("Nessun anno completo utilizzabile.", "No usable complete years.")}</p>}
    {curve?.years.length > 0 && <div className="seasonPaths">
      <p className="hint">{text("Anni inclusi", "Included years")}: {curve.years.map((year) => year.year).join(", ")} · N {curve.years.length}</p>
      <svg viewBox="0 0 790 320" role="img" aria-label={text("Curva media annuale e singoli anni", "Average annual curve and individual years")}>
        {intervals.map(([from, to]) => <rect key={from} x={x(from)} y="20" width={x(to) - x(from)} height="260" className="seasonAnnualWindow" />)}
        {[high, 0, low].map((value) => <g key={value}><line x1="55" x2="765" y1={y(value)} y2={y(value)} stroke="currentColor" opacity="0.2" /><text x="50" y={y(value) + 4} textAnchor="end" fill="currentColor" fontSize="11">{value.toFixed(1)}%</text></g>)}
        {curve.years.map((year) => <polyline key={year.year} className="seasonPathLine" points={`55,${y(0)} ${year.points.map((point) => `${x(point.day)},${y(point.returnPct)}`).join(" ")}`} fill="none"><title>{year.year}</title></polyline>)}
        <polyline className="seasonAnnualMean" points={`55,${y(0)} ${curve.mean.map((point) => `${x(point.day)},${y(point.returnPct)}`).join(" ")}`} fill="none" />
        <text x="55" y="302" fill="currentColor" fontSize="11">{text("Gen", "Jan")}</text><text x="765" y="302" textAnchor="end" fill="currentColor" fontSize="11">{text("Dic", "Dec")}</text>
      </svg>
    </div>}
  </details>;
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
                <Table className="miniTable">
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
                </Table>
              </div>
            )}

            {tab === "intersection" && <div className="tableWrap"><Table className="miniTable"><thead><tr><th>Date DD/MM</th>{windows.flatMap((w) => [<th key={`avg${w}`}>{t.avg} {w}a</th>, <th key={`rate${w}`}>{t.rate} {w}a</th>, <th key={`count${w}`}>N {w}a</th>])}</tr></thead><tbody>{intersections.map((row) => <tr key={row.dateKey}><td>{formatDateKey(row.dateKey)}</td>{windows.flatMap((w) => [<td key={`avg${w}`}>{pct(row.byWindow[w]?.avg)}</td>, <td key={`rate${w}`}>{row.byWindow[w]?.successRate?.toFixed(1) ?? "-"}%</td>, <td key={`count${w}`}>{row.byWindow[w]?.samples ?? 0}</td>])}</tr>)}{!intersections.length && <tr><td colSpan={windows.length * 3 + 1}>{t.noWindow}</td></tr>}</tbody></Table></div>}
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
        <Table className="miniTable">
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
        </Table>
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
            <Table className="miniTable">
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
            </Table>
          </div>
        </div>
      ))}
    </div>
  );
}
