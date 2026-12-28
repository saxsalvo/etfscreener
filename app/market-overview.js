"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "../components/ui/card.js";
import { compareToBenchmark, getMarketOverview, getWatchlistAlerts } from "../lib/market-overview.js";
import { MARKET_ASSETS } from "../lib/market-overview.js";
import { marketComparison } from "../lib/market-history.js";

const STORAGE_KEY = "etf_dashboard_alerts";
const DEFAULT_SETTINGS = { enabled: false, dailyMove: 5 };
const SERIES_COLORS = ["#3478c8", "#a52b42", "#087355", "#73478c", "#e0882e", "#c65f9f", "#866c35", "#4b8da3"];
const COPY = {
  it: {
    title: "Panoramica di mercato",
    intro: "Una lettura rapida tramite ETF di esempio: le aree possono sovrapporsi e non rappresentano l'intero mercato.",
    caveat: "Rendimenti e volumi non misurano entrate o uscite di capitale. I flussi netti effettivi non sono disponibili. Non sono previsioni né consigli di investimento.",
    partial: "Caricamento in corso: la panoramica e gli avvisi possono essere incompleti.",
    error: "Il caricamento non è stato completato: la panoramica e gli avvisi possono essere incompleti.",
    period: "Periodo del confronto",
    periods: { weekReturn: "1 settimana", monthReturn: "1 mese", quarterReturn: "3 mesi", ytdReturn: "Da inizio anno", yearReturn: "1 anno" },
    assets: { equities: "Azioni globali", usEquities: "Azioni USA: grandi società", europeEquities: "Azioni Europa sviluppata", pacificEquities: "Azioni Pacifico sviluppato", bonds: "Obbligazioni USA", euroCorporateBonds: "Obbligazioni societarie in euro", gold: "Oro", commodities: "Materie prime" },
    summary: (first, last, period) => `Nel periodo ${period}, ${first} ha registrato il rendimento maggiore e ${last} il minore tra gli ETF confrontabili.`,
    tie: (period) => `Nel periodo ${period}, gli ETF confrontabili hanno registrato lo stesso rendimento.`,
    insufficient: "Dati confrontabili insufficienti per il riepilogo. Attendi il caricamento o aggiorna le quotazioni.",
    date: "Ultima seduta",
    missing: "Non disponibile",
    relative: "Confronto con VT",
    ahead: "Sopra VT",
    behind: "Sotto VT",
    similar: "Vicino a VT",
    reference: "Riferimento",
    differentCurrency: "Valuta diversa o mancante",
    differentDate: "Data diversa",
    currency: "Valuta",
    rvol: "Volume relativo",
    why: "Perché questi risultati?",
    method: "Gli ETF sono esempi e le esposizioni possono sovrapporsi: VT include anche USA, Europa e Pacifico. VPL copre il Pacifico sviluppato, inclusa l'Australia; IEAC.MI riguarda obbligazioni societarie in euro, non tutte le obbligazioni europee. Il riepilogo confronta solo ETF con la stessa valuta di quotazione di VT e la stessa ultima seduta; servono almeno due valori. Rispetto a VT: sopra o sotto oltre 1 punto percentuale, altrimenti vicino. Settimana e trimestre corrispondono a circa 5 e 60 sedute, mese a circa un mese di calendario. RVOL confronta il volume dell'ultima seduta con la media delle ultime 20, che include la seduta stessa. Non è un flusso netto. Dati ritardati o incompleti; rendimenti senza conversione valutaria, tasse o costi di negoziazione e non necessariamente comprensivi di dividendi.",
    alerts: "Avvisi watchlist",
    alertsHelp: "Facoltativi, mostrati solo qui quando la pagina è aperta e i dati sono caricati. Non sono notifiche in tempo reale.",
    enable: "Attiva avvisi",
    move: "Variazione assoluta giornaliera almeno (%)",
    expense: "TER annuo almeno (%)",
    save: "Salva impostazioni",
    saved: "Impostazioni salvate in questo browser.",
    activeSettings: (move, ter) => `Soglie attive: variazione ${move}% · TER ${ter}%.`,
    invalid: "Inserisci soglie numeriche maggiori di zero.",
    storageReadError: "Impossibile leggere le impostazioni degli avvisi. Sono usati i valori iniziali.",
    storageWriteError: "Impossibile salvare le impostazioni degli avvisi nel browser.",
    disabled: "Avvisi disattivati.",
    emptyWatchlist: "Aggiungi ETF alla watchlist con la stella nella tabella.",
    noAlerts: "Nessuna soglia raggiunta tra i dati disponibili.",
    dailyAlert: "variazione giornaliera",
    terAlert: "TER riportato",
    unavailable: (n) => `Dati non disponibili per ${n} ETF della watchlist; gli avvisi relativi potrebbero mancare.`,
    missingMetrics: (n) => `Variazione giornaliera o TER mancanti per ${n} ETF della watchlist; non è possibile valutare tutte le soglie.`,
  },
  en: {
    title: "Market overview",
    intro: "A quick view using example ETFs: regions may overlap and do not represent the entire market.",
    caveat: "Returns and volumes do not measure capital inflows or outflows. Actual net flows are not available. These are not forecasts or investment advice.",
    partial: "Loading: the overview and alerts may be incomplete.",
    error: "Loading did not complete: the overview and alerts may be incomplete.",
    period: "Comparison period",
    periods: { weekReturn: "1 week", monthReturn: "1 month", quarterReturn: "3 months", ytdReturn: "Year to date", yearReturn: "1 year" },
    assets: { equities: "Global equities", usEquities: "US large-cap equities", europeEquities: "Developed European equities", pacificEquities: "Developed Pacific equities", bonds: "US bonds", euroCorporateBonds: "Euro corporate bonds", gold: "Gold", commodities: "Commodities" },
    summary: (first, last, period) => `Over ${period}, ${first} had the highest return and ${last} the lowest among comparable ETFs.`,
    tie: (period) => `Over ${period}, comparable ETFs had the same return.`,
    insufficient: "Not enough comparable data for a summary. Wait for loading or refresh quotes.",
    date: "Last session",
    missing: "Unavailable",
    relative: "Compared with VT",
    ahead: "Above VT",
    behind: "Below VT",
    similar: "Close to VT",
    reference: "Reference",
    differentCurrency: "Different or missing currency",
    differentDate: "Different date",
    currency: "Currency",
    rvol: "Relative volume",
    why: "Why these results?",
    method: "These ETFs are examples and exposures can overlap: VT includes US, Europe and Pacific equities. VPL covers the developed Pacific including Australia; IEAC.MI covers euro corporate bonds, not all European bonds. The summary compares only ETFs with the same listing currency as VT and the same latest session; at least two values are required. Compared with VT: above or below by more than 1 percentage point, otherwise close. Week and quarter are approximately 5 and 60 sessions, month is about one calendar month. RVOL compares the latest session's volume with the last 20 sessions' average, including that session. It is not a net flow. Data may be delayed or incomplete; returns exclude currency conversion, taxes and trading costs, and do not necessarily include dividends.",
    alerts: "Watchlist alerts",
    alertsHelp: "Optional, shown only here while the page is open and data is loaded. These are not real-time notifications.",
    enable: "Enable alerts",
    move: "Absolute daily move at least (%)",
    expense: "Annual TER at least (%)",
    save: "Save settings",
    saved: "Settings saved in this browser.",
    activeSettings: (move, ter) => `Active thresholds: move ${move}% · TER ${ter}%.`,
    invalid: "Enter numeric thresholds greater than zero.",
    storageReadError: "Could not read alert settings. Initial values are being used.",
    storageWriteError: "Could not save alert settings in this browser.",
    disabled: "Alerts are disabled.",
    emptyWatchlist: "Add ETFs to the watchlist using the star in the table.",
    noAlerts: "No thresholds reached among available data.",
    dailyAlert: "daily change",
    terAlert: "reported TER",
    unavailable: (n) => `Data unavailable for ${n} watchlist ETFs; their alerts may be missing.`,
    missingMetrics: (n) => `Daily change or TER missing for ${n} watchlist ETFs; not all thresholds can be evaluated.`,
  },
};

function isValidSettings(settings) {
  return settings && typeof settings.enabled === "boolean" &&
    typeof settings.dailyMove === "number" && Number.isFinite(settings.dailyMove) && settings.dailyMove > 0;
}

function percent(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${value > 0 ? "+" : ""}${value.toFixed(2)}%` : "-";
}

export default function MarketOverview({ rows, watchlist, loading, error, lang, historyRefresh }) {
  const t = COPY[lang];
  const [period, setPeriod] = useState("monthReturn");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState({ enabled: false, dailyMove: "5" });
  const [notice, setNotice] = useState("");
  const [histories, setHistories] = useState(null);
  const [rates, setRates] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [terFilter, setTerFilter] = useState("");
  const [selected, setSelected] = useState(["VT", "BND"]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!isValidSettings(parsed)) throw new Error("Invalid alert settings");
      setSettings(parsed);
      setDraft({ enabled: parsed.enabled, dailyMove: String(parsed.dailyMove) });
    } catch {
      setNotice("storageReadError");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setHistoryError("");
    setHistories(null);
    setRates(null);
    const get = async (url, label) => {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(`${label}: ${body.error || `HTTP ${response.status}`}`);
      return body;
    };
    Promise.all([Promise.all(MARKET_ASSETS.map((asset) => get(`/api/history?ticker=${encodeURIComponent(asset.ticker)}${historyRefresh ? "&refresh=1" : ""}`, asset.ticker))), get(`/api/portfolio-rates${historyRefresh ? "?refresh=1" : ""}`, "BCE")])
      .then(([loaded, fx]) => { setHistories(loaded); setRates(fx.rates); })
      .catch((e) => { if (e.name !== "AbortError") setHistoryError(e.message); });
    return () => controller.abort();
  }, [historyRefresh]);

  const comparison = useMemo(() => {
    if (!histories || !rates) return null;
    try { return { data: marketComparison(histories, rates, currency) }; }
    catch (e) { return { error: e.message }; }
  }, [histories, rates, currency]);
  const overview = useMemo(() => {
    const calculated = comparison?.data?.rows || [];
    return getMarketOverview(calculated.map((row) => {
      const quote = rows.find((item) => item.ticker === row.ticker);
      return { ...quote, ...row, volumeDate: quote?.lastDate?.slice(0, 10), ok: true };
    }), period);
  }, [rows, period, comparison]);
  const watch = useMemo(() => getWatchlistAlerts(rows, watchlist, settings), [rows, watchlist, settings]);
  const missingMetrics = rows.filter((row) => row.ok && watchlist.includes(row.ticker) &&
    !Number.isFinite(row.dailyReturn)).length;
  const benchmark = overview.benchmark;
  const assetLabel = (ticker) => {
    const asset = MARKET_ASSETS.find((item) => item.ticker === ticker);
    return asset ? t.assets[asset.key] : ticker;
  };
  const seriesColor = (ticker) => SERIES_COLORS[MARKET_ASSETS.findIndex((asset) => asset.ticker === ticker)];

  function saveSettings(event) {
    event.preventDefault();
    const next = {
      enabled: draft.enabled,
      dailyMove: Number(draft.dailyMove),
    };
    if (!isValidSettings(next)) {
      setNotice("invalid");
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSettings(next);
      setNotice("saved");
    } catch {
      setNotice("storageWriteError");
    }
  }

  function relativeLabel(asset) {
    const result = compareToBenchmark(asset, benchmark, period);
    return result === "currency" ? t.differentCurrency : result === "date" ? t.differentDate : t[result];
  }

  return (
    <Card as="section" className="marketOverview" aria-labelledby="market-overview-title">
      <div className="marketHeading">
        <div><h2 id="market-overview-title">{t.title}</h2><p>{t.intro}</p></div>
        <label className="marketPeriod">{t.period}
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            {Object.entries(t.periods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="marketPeriod">{t.currency}<select value={currency} onChange={(event) => setCurrency(event.target.value)}><option>EUR</option><option>USD</option></select></label>
      </div>
      <p className="marketCaveat">{t.caveat}</p>
      <p className="hint">{lang === "it" ? `Prezzi rettificati e cambi BCE, ultima seduta comune: ${comparison?.data?.date || "—"}.` : `Adjusted prices and ECB rates, latest common session: ${comparison?.data?.date || "—"}.`}</p>
      {histories && <details><summary>{lang === "it" ? "Storici archiviati: date e snapshot" : "Archived histories: dates and snapshots"}</summary><p className="hint">{lang === "it" ? "Gli storici possono essere vecchi; usa Aggiorna dati per richiedere un aggiornamento esplicito." : "Histories may be stale; use Refresh data to explicitly request an update."}</p><ul>{histories.map((history) => <li key={history.ticker}>{history.ticker}: {history.archive ? `#${history.archive.id} · ${history.archive.fetchedAt}` : "—"}</li>)}</ul></details>}
      {(historyError || comparison?.error) && <p className="error" role="alert">{lang === "it" ? "Confronto non disponibile" : "Comparison unavailable"}: {historyError || comparison.error}</p>}
      {!comparison && !historyError && <p role="status">{lang === "it" ? "Caricamento storici e cambi…" : "Loading histories and exchange rates…"}</p>}
      {(loading || error) && <p className="marketNotice" role="status">{error ? t.error : t.partial}</p>}
      <p className="marketSummary">
        {overview.ranked.length
          ? overview.ranked[0].row[period] === overview.ranked[overview.ranked.length - 1].row[period]
            ? t.tie(t.periods[period])
            : t.summary(t.assets[overview.ranked[0].key], t.assets[overview.ranked[overview.ranked.length - 1].key], t.periods[period])
          : t.insufficient}
      </p>
      {overview.ranked.length > 0 && <div className="marketRanking">
        {overview.ranked.map((asset) => {
          const value = asset.row[period];
          const scale = Math.max(...overview.ranked.map((item) => Math.abs(item.row[period])), 0.01);
          return <div key={asset.ticker}><span className="marketRankLabel">{t.assets[asset.key]} <small>{asset.ticker}</small></span><div className="marketRankTrack"><span className={value >= 0 ? "marketRankPositive" : "marketRankNegative"} style={{ width: `${Math.abs(value) / scale * 100}%` }} /></div><strong>{percent(value)}</strong></div>;
        })}
      </div>}
      <div className="marketCards">
        {overview.assets.map((asset) => (
          <article className="marketCard" key={asset.ticker}>
            <h3>{t.assets[asset.key]}</h3>
            <p className="marketTicker">{asset.ticker} · {t.currency}: {asset.row?.currency || t.missing} · {t.date}: {asset.date || t.missing}</p>
            <dl>
              {Object.entries(t.periods).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{percent(asset.row?.[key])}</dd></div>)}
              <div><dt>{lang === "it" ? "Volatilità annualizzata" : "Annualized volatility"}</dt><dd>{percent(asset.row?.volatility)}</dd></div>
              <div><dt>{lang === "it" ? "Dal massimo a 1 anno" : "From 1-year high"}</dt><dd>{percent(asset.row?.fromHigh)}</dd></div>
              <div><dt>{lang === "it" ? "Dalla media 200 sedute" : "From 200-session average"}</dt><dd>{percent(asset.row?.fromMa200)}</dd></div>
              <div><dt>{t.rvol} ({asset.row?.volumeDate || "—"})</dt><dd>{Number.isFinite(asset.row?.relativeVolume) ? `${asset.row.relativeVolume.toFixed(2)}x` : "-"}</dd></div>
            </dl>
            {Number.isFinite(asset.row?.relativeVolume) && <p>{asset.row.relativeVolume < 0.5 ? (lang === "it" ? "Meno della metà del volume medio recente." : "Less than half the recent average volume.") : asset.row.relativeVolume < 1 ? (lang === "it" ? "Volume sotto la media recente." : "Volume below the recent average.") : (lang === "it" ? "Volume almeno pari alla media recente." : "Volume at least equal to the recent average.")} {asset.row.relativeVolume < 0.7 && /-(12-(2[3-9]|3[01])|01-0[1-7])$/.test(asset.row.volumeDate || "") && (lang === "it" ? "Possibile effetto festività." : "Holiday sessions may affect volume.")}</p>}
            <p className="marketRelative">{t.relative}: <strong>{asset.row ? relativeLabel(asset) : t.missing}</strong></p>
            {({ VT: "VWCE.MI", SPY: "SXR8.DE", VGK: "VEUR.AS" })[asset.ticker] && <p>{lang === "it" ? "Alternativa UCITS indicativa, non identica" : "Indicative UCITS alternative, not identical"}: {({ VT: "VWCE.MI", SPY: "SXR8.DE", VGK: "VEUR.AS" })[asset.ticker]}</p>}
            <p><Link href={`/future-seasonality?ticker=${encodeURIComponent(asset.ticker)}`}>{lang === "it" ? "Stagionalità" : "Seasonality"}</Link> · <Link href="/portfolio">{lang === "it" ? "Portafoglio" : "Portfolio"}</Link></p>
          </article>
        ))}
      </div>
      {comparison?.data && <details className="marketDetails"><summary>{lang === "it" ? "Grafico a base 100" : "Base-100 chart"}</summary>
        <p>{lang === "it" ? "Seleziona gli ETF; ultimo anno su date comuni." : "Select ETFs; last year on common dates."}</p>
        <div className="marketChartOptions">
          {comparison.data.rows.map((row) => <label key={row.ticker}>
            <input type="checkbox" checked={selected.includes(row.ticker)} onChange={(event) => setSelected(event.target.checked ? [...selected, row.ticker] : selected.filter((item) => item !== row.ticker))} />
            <span className="marketSeriesSwatch" style={{ backgroundColor: seriesColor(row.ticker) }} aria-hidden="true" />
            <span>{assetLabel(row.ticker)} <small>({row.ticker})</small></span>
          </label>)}
        </div>
        {(() => { const series = comparison.data.rows.filter((row) => selected.includes(row.ticker) && row.series.length); const values = series.flatMap((row) => row.series.map((point) => point.value)); const low = Math.min(...values, 100); const high = Math.max(...values, 100);
          return <><svg className="portfolioHistory" viewBox="0 0 600 180" role="img" aria-label={lang === "it" ? "Confronto normalizzato" : "Normalized comparison"}>{series.map((row) => <polyline key={row.ticker} fill="none" stroke={seriesColor(row.ticker)} strokeWidth="2" points={row.series.map((point, index) => `${row.series.length === 1 ? 300 : index / (row.series.length - 1) * 590 + 5},${175 - (point.value - low) / (high - low || 1) * 170}`).join(" ")} />)}</svg>
            <p>{series.map((row) => <span key={row.ticker} style={{ marginRight: 12, color: seriesColor(row.ticker) }}>{assetLabel(row.ticker)} ({row.ticker})</span>)}</p></>;
        })()}
      </details>}
      <details className="marketDetails"><summary>{t.why}</summary><p>{lang === "it" ? "Prezzi rettificati Yahoo e cambi di riferimento BCE alla stessa data, o ultima pubblicazione precedente entro 7 giorni. I periodi usano sedute comuni: settimana circa cinque sedute, mese e anno date di calendario, inizio anno dalla chiusura dell'anno precedente. Volatilità giornaliera annualizzata e media su sedute comuni. RVOL riguarda l'ultima seduta disponibile del singolo ETF, non necessariamente la seduta comune; non misura flussi. Tasse e costi di negoziazione esclusi." : "Yahoo adjusted prices and ECB reference rates on the same date, or the latest previous rate within 7 days. Periods use common sessions: week about five sessions; month and year calendar dates; year to date starts at the prior year close. Annualized daily volatility and average use common sessions. Relative volume uses each ETF's latest session, not necessarily the common date; it is not a fund flow. Taxes and trading costs excluded."}</p></details>
      <div className="marketSections">
        <section className="marketSection">
          <label>{lang === "it" ? "Filtra watchlist per TER massimo (%)" : "Filter watchlist by maximum TER (%)"} <input type="number" min="0" step="any" value={terFilter} onChange={(event) => setTerFilter(event.target.value)} /></label>
          {terFilter !== "" && <p>{rows.filter((row) => row.ok && watchlist.includes(row.ticker) && Number.isFinite(row.ter) && row.ter <= Number(terFilter)).map((row) => `${row.ticker} (${row.ter.toFixed(2)}%)`).join(", ") || t.missing} · {lang === "it" ? "TER non disponibili esclusi" : "Missing TER excluded"}</p>}
          <h3>{t.alerts}</h3>
          <p>{t.alertsHelp}</p>
          <form onSubmit={saveSettings} className="alertSettings">
            <label className="alertToggle"><input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} /> {t.enable}</label>
            <label>{t.move}<input type="number" min="0.01" step="any" value={draft.dailyMove} onChange={(event) => setDraft({ ...draft, dailyMove: event.target.value })} /></label>
            <button type="submit" className="button">{t.save}</button>
          </form>
          {notice && <p role="status" className="marketNotice">{t[notice]}</p>}
          {!settings.enabled ? <p>{t.disabled}</p> : !watchlist.length ? <p>{t.emptyWatchlist}</p> : (
            <div aria-live="polite">
              <p>{lang === "it" ? `Soglia attiva: variazione ${settings.dailyMove}%.` : `Active threshold: daily move ${settings.dailyMove}%.`}</p>
              {watch.alerts.length ? <ul>{watch.alerts.map((alert) => (
                <li key={`${alert.ticker}-${alert.type}`}><strong>{alert.ticker}</strong>: {t.dailyAlert} {percent(alert.value)} · {t.date}: {alert.date || t.missing}</li>
              ))}</ul> : <p>{t.noAlerts}</p>}
              {watch.unavailable.length > 0 && <p className="marketNotice">{t.unavailable(watch.unavailable.length)}</p>}
              {missingMetrics > 0 && <p className="marketNotice">{lang === "it" ? `Variazione giornaliera mancante per ${missingMetrics} ETF.` : `Daily change unavailable for ${missingMetrics} ETFs.`}</p>}
            </div>
          )}
        </section>
      </div>
      <p><Link href="/education">{lang === "it" ? "Impara le basi nella pagina Formazione" : "Learn the basics on the education page"}</Link></p>
    </Card>
  );
}
