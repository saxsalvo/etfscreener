"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_FAMOUS_ETF_TICKERS, getTickerCategories } from "../../lib/etfs";
import { categoryLabel } from "../../lib/category-labels";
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
  const [ordering, setOrdering] = useState("date");
  const [page, setPage] = useState(1);
  const [progress, setProgress] = useState(null);
  const [failures, setFailures] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [insufficient, setInsufficient] = useState(0);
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
        coverage === "" || Number(coverage) < 50 || Number(coverage) > 100 || minSuccess === "" || Number(minSuccess) < 0 || Number(minSuccess) > 100) {
      setError(text("Controlla date e soglie: date future entro un anno; ricerca tra 5 e 93 giorni; copertura 50–100%; successo 0–100%.", "Check dates and thresholds: future dates within one year; search range 5–93 days; coverage 50–100%; success 0–100%."));
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setRows([]);
    setFailures([]);
    setWarnings([]);
    setInsufficient(0);
    setPage(1);
    setError("");
    setProgress({ done: 0, total: tickers.length, cancelled: false, mode, start, end, regime, trend, coverage, minSuccess });
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(3, tickers.length) }, async () => {
      while (cursor < tickers.length && !controller.signal.aborted) {
        const ticker = tickers[cursor++];
        try {
          const query = new URLSearchParams({ ticker, start, end, mode, regime, trend, coverage, minSuccess });
          const response = await fetch(`/api/seasonality-research?${query}`, { signal: controller.signal, cache: "no-store" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
          if (data.benchmarkError) setWarnings((current) => [...current, `${ticker}: ${data.benchmarkError}`]);
          if (mode === "search" && !data.eligibleWindows) setInsufficient((current) => current + 1);
          setRows((current) => [...current, ...data.results.map((result) => ({ ticker, name: data.name, ...result, qualifyingWindows: data.qualifyingWindows, firstPriceDate: data.firstPriceDate, lastPriceDate: data.lastPriceDate, fetchedAt: data.fetchedAt }))]);
        } catch (e) {
          if (e.name !== "AbortError") setFailures((current) => [...current, { ticker, message: e.message || String(e) }]);
        } finally {
          if (!controller.signal.aborted) setProgress((current) => ({ ...current, done: current.done + 1 }));
        }
      }
    }));
    setProgress((current) => ({ ...current, cancelled: controller.signal.aborted }));
    setRunning(false);
    if (abortRef.current === controller) abortRef.current = null;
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

  const sortedRows = useMemo(() => [...rows].sort((a, b) => ordering === "score"
    ? (b.score ?? -1) - (a.score ?? -1) || a.startDate.localeCompare(b.startDate)
    : a.startDate.localeCompare(b.startDate) || (b.score ?? -1) - (a.score ?? -1)), [rows, ordering]);
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / 20));

  return (
    <main className="page">
      <Navigation lang={lang} active="seasonality" />
      <h1 className="title">{text("Laboratorio stagionalità", "Seasonality lab")}</h1>
      <p className="subtitle">{text("Esplora finestre future e confronta i risultati storici su 10, 15, 20 e 30 anni.", "Explore future windows and compare 10, 15, 20 and 30 years of history.")}</p>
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
        <div className="actions"><button type="submit" className="button primary" disabled={running}>{text("Avvia analisi", "Start analysis")}</button>{running && <button type="button" className="button" onClick={() => abortRef.current?.abort()}>{text("Interrompi", "Cancel")}</button>}</div>
      </form>
      <p className="hint">{text("Ricerca: intervallo massimo 93 giorni, finestre interamente comprese tra le date, durate da 5 a 60 giorni a passi di 5; mostrate al massimo le 5 migliori per ETF. Periodo esatto: usa entrambe le date selezionate.", "Search: up to 93 days; windows fall entirely inside the dates, with durations of 5–60 days in 5-day steps; up to 5 best per ETF. Exact period uses both selected dates.")}</p>
      <p className="hint">{text("La copertura confronta gli anni osservati con quelli richiesti; servono anche almeno 5 campioni nel regime scelto. Il punteggio è il successo minimo tra i soli orizzonti sufficienti: ETF con storici diversi non sono direttamente comparabili.", "Coverage compares observed and requested years; at least 5 samples in the selected regime are also required. The score is the minimum win rate across sufficient horizons only: ETFs with different histories are not directly comparable.")}</p>
      <p className="hint">{text("Trend ETF: rendimento dalla chiusura di 20 sedute prima alla chiusura di ingresso; se mancano dati sufficienti il trend è sconosciuto. Il filtro si combina con il regime SPY e richiede almeno 5 campioni. La chiusura di ingresso è nota solo a fine seduta.", "ETF trend: return from the close 20 sessions earlier to the entry close; insufficient history means unknown trend. The filter combines with the SPY regime and requires at least 5 samples. The entry close is only known at the end of the session.")}</p>
      <p className="seasonResearchNotice">{text("Dati Yahoo: chiusura, con adjusted close solo se la chiusura manca; dividendi non necessariamente inclusi. Bull/bear: SPY sopra/sotto SMA200 alla prima seduta della finestra, non classificazione dell'intero anno. Benchmark mancante = regime sconosciuto. La ricerca ottimizza sugli stessi dati storici e può sovrastimare i risultati; non è una previsione né consulenza.", "Yahoo prices use close, falling back to adjusted close; dividends are not necessarily included. Bull/bear: SPY above/below SMA200 at the first session of the window, not a classification of the entire year. Missing benchmark = unknown regime. Searching and scoring on the same history can overstate results; this is neither a forecast nor advice.")}</p>
      {scope === "catalog" && <p className="hint">{text("Il catalogo completo richiede molte richieste Yahoo e può impiegare tempo o incontrare limiti. Interrompi arresta l'invio di nuove richieste; quelle già avviate possono continuare sul server.", "Scanning the full catalog sends many Yahoo requests and may take time or hit rate limits. Cancel stops new requests; those already started may continue on the server.")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {running && <LoadingIndicator>{text("Analisi stagionale in corso", "Seasonality analysis in progress")}</LoadingIndicator>}
      {progress && <p role="status">{text("Elaborati", "Processed")} {progress.done}/{progress.total} · {text("errori", "errors")}: {failures.length}{progress.mode === "search" ? ` · ${text("storico/filtri insufficienti", "insufficient history/filters")}: ${insufficient}` : ""}{progress.cancelled ? ` · ${text("interrotto", "cancelled")}` : ""}<br />{progress.mode === "search" ? text("Ricerca", "Search") : text("Periodo esatto", "Exact period")}: {progress.start} → {progress.end} · {text("regime", "regime")}: {progress.regime} · trend: {progress.trend} · {text("copertura", "coverage")}: {progress.coverage}%{progress.mode === "search" ? ` · ${text("successo minimo", "minimum win rate")}: ${progress.minSuccess}%` : ""}</p>}
      {failures.length > 0 && <details><summary>{text("Mostra errori dei ticker", "Show ticker errors")} ({failures.length})</summary><ul>{failures.map((item) => <li key={item.ticker}>{item.ticker}: {item.message}</li>)}</ul></details>}
      {warnings.length > 0 && <details><summary className="error">{text("Benchmark SPY non disponibile", "SPY benchmark unavailable")} ({warnings.length})</summary><ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
      <div className="seasonResultsHead"><h2>{text("Risultati", "Results")} ({rows.length})</h2><label>{text("Ordina per", "Order by")} <select value={ordering} onChange={(e) => { setOrdering(e.target.value); setPage(1); }}><option value="date">{text("Data iniziale", "Start date")}</option><option value="score">{text("Successo minimo", "Minimum success")}</option></select></label></div>
      {!running && progress && !progress.cancelled && !rows.length && <p>{text("Nessuna finestra trovata. Verifica copertura, soglia, regime ed eventuali errori.", "No windows found. Check coverage, threshold, regime and errors.")}</p>}
      {sortedRows.slice((page - 1) * 20, page * 20).map((item) => <ResearchResult key={`${item.ticker}-${item.startDate}-${item.endDate}`} item={item} lang={lang} onHistory={() => openTicker(item.ticker)} />)}
      {rows.length > 20 && <nav className="tablePagination" aria-label={text("Pagine risultati", "Result pages")}><button className="button small" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>{text("Precedente", "Previous")}</button><span>{page} / {pageCount}</span><button className="button small" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page >= pageCount}>{text("Successiva", "Next")}</button></nav>}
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

function ResearchResult({ item, lang, onHistory }) {
  const text = (italian, english) => lang === "it" ? italian : english;
  const rate = (value) => value == null ? "–" : `${value.toFixed(1)}%`;
  const genericCategories = ["europeUCITS", "extendedEuropeUCITS", "requestedEtfs", "requestedEtfs2", "liquidGlobalEtfs", "extendedOther"];
  const categories = getTickerCategories(item.ticker).filter((category) => !genericCategories.includes(category));
  return (
    <article className="seasonResult">
      <div className="seasonResultTop"><div><strong>{item.ticker}</strong>{item.name && item.name !== item.ticker ? ` — ${item.name}` : ""} · {item.startDate} → {item.endDate} · {item.durationDays} {text("giorni", "days")}</div><strong>{text("Successo minimo", "Minimum win rate")}: {rate(item.score)}</strong></div>
      <p className="hint">{text("Categorie indicative del catalogo", "Indicative catalog categories")}: {categories.length ? categories.map((category) => categoryLabel(category, lang)).join(" · ") : text("non disponibili", "unavailable")}</p>
      {item.qualifyingWindows != null && <small className="hint">{text("Finestre compatibili per questo ETF", "Qualifying windows for this ETF")}: {item.qualifyingWindows}</small>}
      <div className="seasonPeriodGrid">{[10, 15, 20, 30].map((years) => {
        const stats = item.periods[years];
        return <div key={years}><strong>{years} {text("anni", "years")}</strong><span>{rate(stats.successRate)} · N {stats.samples}</span><span>{text("Rendimento medio", "Average return")}: <strong className={cls(stats.average)}>{pct(stats.average)}</strong></span><small>{text("Storico", "History")} {stats.available}/{years} · {stats.sufficient ? text("sufficiente", "sufficient") : text("insufficiente", "insufficient")}</small></div>;
      })}</div>
      <details><summary>{text("Statistiche e risultati anno per anno", "Statistics and year-by-year results")}</summary>
        <p className="hint">{text("Storico disponibile", "Available history")}: {item.firstPriceDate} → {item.lastPriceDate} · {text("richiesto", "fetched")}: {new Date(item.fetchedAt).toLocaleString(lang)}</p>
        <p className="hint">{text("La dispersione è la deviazione standard dei rendimenti delle finestre storiche, non la volatilità annualizzata. Le colonne Bull/Bear riepilogano tutti i campioni disponibili, indipendentemente dai filtri.", "Dispersion is the standard deviation of historical window returns, not annualized volatility. Bull/Bear columns summarize all available samples, regardless of filters.")}</p>
        <div className="tableWrap"><table className="miniTable"><thead><tr><th>{text("Anni", "Years")}</th><th>N</th><th>{text("Successo", "Win rate")}</th><th>{text("Media", "Average")}</th><th>{text("Mediana", "Median")}</th><th>{text("Dispersione", "Dispersion")}</th><th>{text("Migliore", "Best")}</th><th>{text("Peggiore", "Worst")}</th><th>Bull N / {text("successo", "win rate")} / {text("media", "average")}</th><th>Bear N / {text("successo", "win rate")} / {text("media", "average")}</th><th>{text("Regime sconosciuto", "Unknown regime")}</th></tr></thead><tbody>{[10, 15, 20, 30].map((years) => { const s = item.periods[years]; return <tr key={years}><td>{years}</td><td>{s.samples}</td><td>{rate(s.successRate)}</td><td>{pct(s.average)}</td><td>{pct(s.median)}</td><td>{s.dispersion == null ? "–" : `${s.dispersion.toFixed(2)}%`}</td><td>{pct(s.best)}</td><td>{pct(s.worst)}</td><td>{s.bull.samples} / {rate(s.bull.successRate)} / {pct(s.bull.average)}</td><td>{s.bear.samples} / {rate(s.bear.successRate)} / {pct(s.bear.average)}</td><td>{s.unknown}</td></tr>; })}</tbody></table></div>
        <details><summary>{text("Confronto delle curve annuali", "Compare yearly curves")}</summary><p className="hint">{text("Tutti gli anni disponibili, anche fuori dai filtri. Ogni linea parte da 0% alla prima seduta disponibile; asse orizzontale: giorni dalla data iniziale prevista. Le sedute mancanti sono collegate, non stimate.", "All available years, including those outside the filters. Each line starts at 0% on its first available session; horizontal axis: days from the scheduled start. Missing sessions are connected, not estimated.")}</p><ResearchPaths observations={item.observations} duration={item.durationDays} lang={lang} /></details>
        <details><summary>{text("Grafico dei rendimenti annuali", "Chart of yearly returns")}</summary><p className="hint">{text("Tutti i campioni disponibili, inclusi quelli fuori dal regime selezionato. Le barre negative sono a sinistra dello zero.", "All available samples, including those outside the selected regime. Negative bars are to the left of zero.")}</p><YearlyChart observations={item.observations} /></details>
        <div className="tableWrap"><table className="miniTable"><thead><tr><th>{text("Anno iniziale", "Start year")}</th><th>{text("Ingresso", "Entry")}</th><th>{text("Uscita", "Exit")}</th><th>{text("Rendimento", "Return")}</th><th>{text("Regime", "Regime")}</th><th>{text("Trend precedente (20 sedute)", "Prior trend (20 sessions)")}</th></tr></thead><tbody>{item.observations.map((observation) => <tr key={observation.year}><td>{observation.year}</td><td>{observation.entryDate}</td><td>{observation.exitDate}</td><td>{pct(observation.returnPct)}</td><td>{observation.regime || text("sconosciuto", "unknown")}</td><td>{pct(observation.priorReturn)}</td></tr>)}</tbody></table></div>
        <button type="button" className="button small" onClick={onHistory}>{text("Analisi giornaliera e mensile", "Daily and monthly analysis")}</button>
      </details>
    </article>
  );
}

function ResearchPaths({ observations, duration, lang }) {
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
  const color = (index) => `hsl(${Math.round(index * 360 / paths.length)} 75% 48%)`;
  return <div className="seasonPaths">
    <svg viewBox="0 0 790 320" role="img" aria-label={lang === "it" ? "Rendimenti cumulati delle finestre storiche per anno" : "Cumulative returns for historical windows by year"}>
      {[high, 0, low].map((value) => <g key={value}><line x1="55" x2="765" y1={y(value)} y2={y(value)} stroke="currentColor" opacity="0.25" /><text x="50" y={y(value) + 4} textAnchor="end" fill="currentColor" fontSize="11">{value.toFixed(1)}%</text></g>)}
      {paths.map((sample, index) => <polyline key={sample.year} points={sample.path.map((point) => `${x(point.day)},${y(point.returnPct)}`).join(" ")} fill="none" stroke={color(index)} strokeWidth="2"><title>{sample.year}: {pct(sample.returnPct)}</title></polyline>)}
      <text x="55" y="302" fill="currentColor" fontSize="11">0</text><text x="765" y="302" textAnchor="end" fill="currentColor" fontSize="11">{maxDay} {lang === "it" ? "giorni" : "days"}</text>
    </svg>
    <div className="seasonPathsLegend">{paths.map((sample, index) => <span key={sample.year}><span aria-hidden="true" style={{ backgroundColor: color(index) }} />{sample.year}: {pct(sample.returnPct)}</span>)}</div>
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
