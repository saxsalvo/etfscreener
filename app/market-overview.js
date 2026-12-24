"use client";

import { useEffect, useMemo, useState } from "react";
import { getMarketOverview, getWatchlistAlerts } from "../lib/market-overview.js";

const STORAGE_KEY = "etf_dashboard_alerts";
const DEFAULT_SETTINGS = { enabled: false, dailyMove: 5, maxTer: 1 };
const COPY = {
  it: {
    title: "Panoramica di mercato",
    intro: "Una lettura rapida basata su quattro ETF rappresentativi, non sull'intero mercato.",
    caveat: "Rendimenti e volumi non misurano entrate o uscite di capitale. I flussi netti effettivi non sono disponibili. Non sono previsioni né consigli di investimento.",
    partial: "Caricamento in corso: la panoramica e gli avvisi possono essere incompleti.",
    error: "Il caricamento non è stato completato: la panoramica e gli avvisi possono essere incompleti.",
    period: "Periodo del confronto",
    periods: { weekReturn: "1 settimana", monthReturn: "1 mese", quarterReturn: "3 mesi" },
    assets: { equities: "Azioni globali", bonds: "Obbligazioni USA", gold: "Oro", commodities: "Materie prime" },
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
    rvol: "Volume relativo",
    why: "Perché questi risultati?",
    method: "Gli ETF sono esempi, non rappresentano perfettamente ogni asset. Il riepilogo confronta i rendimenti dello stesso periodo e della stessa ultima seduta; servono almeno due valori. Rispetto a VT: sopra o sotto oltre 1 punto percentuale, altrimenti vicino. I dati possono essere ritardati o datati; controlla la data. Settimana e trimestre corrispondono a circa 5 e 60 sedute, mese a circa un mese di calendario. RVOL confronta il volume dell'ultima seduta con la media delle ultime 20, che include la seduta stessa. Non è un flusso netto; il volume può essere parziale durante la seduta. Rendimenti in valuta di quotazione, senza conversione valutaria, tasse o costi di negoziazione.",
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
    education: "Guida rapida per iniziare",
    basics: "Diversificare significa distribuire il rischio, non eliminarlo. Prima di investire valuta orizzonte temporale, capacità di sostenere perdite, liquidità necessaria e situazione personale.",
    checklist: "Controlla indice seguito, composizione, costi, valuta, borsa, dimensione e documentazione del fondo. Una buona performance recente o un volume elevato non garantiscono rendimenti futuri.",
    practical: "La valuta di quotazione non elimina necessariamente il rischio cambio degli asset sottostanti. Prezzo di mercato, NAV e spread denaro/lettera possono differire. Trattamento fiscale e compensazione delle minusvalenze dipendono da strumento e situazione personale: verifica con un professionista.",
    examplesTitle: "Esempi puramente illustrativi, non portafogli consigliati",
    examples: "Tre combinazioni ipotetiche azioni / obbligazioni: 20% / 80%, 60% / 40%, 80% / 20%. Hanno esposizioni e rischi diversi; anche le obbligazioni possono perdere valore. Non includono liquidità, costi, tasse o esigenze individuali.",
    review: "Un controllo periodico può verificare se i pesi si sono allontanati dall'allocazione scelta; eventuali modifiche comportano costi e conseguenze fiscali da valutare.",
  },
  en: {
    title: "Market overview",
    intro: "A quick view based on four representative ETFs, not the entire market.",
    caveat: "Returns and volumes do not measure capital inflows or outflows. Actual net flows are not available. These are not forecasts or investment advice.",
    partial: "Loading: the overview and alerts may be incomplete.",
    error: "Loading did not complete: the overview and alerts may be incomplete.",
    period: "Comparison period",
    periods: { weekReturn: "1 week", monthReturn: "1 month", quarterReturn: "3 months" },
    assets: { equities: "Global equities", bonds: "US bonds", gold: "Gold", commodities: "Commodities" },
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
    rvol: "Relative volume",
    why: "Why these results?",
    method: "These ETFs are examples and do not perfectly represent each asset class. The summary compares returns over the same period and last session; at least two values are required. Compared with VT: above or below by more than 1 percentage point, otherwise close. Data may be delayed or stale; check the date. Week and quarter are approximately 5 and 60 sessions, month is about one calendar month. RVOL compares the latest session's volume with the last 20 sessions' average, including that session. It is not a net flow; volume may be incomplete during trading. Returns are in the listing currency, without currency conversion, taxes or trading costs.",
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
    education: "A quick guide to getting started",
    basics: "Diversification spreads risk; it does not eliminate it. Consider your time horizon, ability to bear losses, liquidity needs and personal circumstances before investing.",
    checklist: "Check the tracked index, holdings, costs, currency, exchange, fund size and documentation. Strong recent performance or volume does not guarantee future returns.",
    practical: "Listing currency does not necessarily remove currency risk from the underlying assets. Market price, NAV and bid/ask spread may differ. Tax treatment and loss offsets depend on the instrument and personal circumstances: consult a qualified professional.",
    examplesTitle: "Purely illustrative examples, not recommended portfolios",
    examples: "Three hypothetical equity / bond combinations: 20% / 80%, 60% / 40%, 80% / 20%. They have different exposures and risks; bonds can lose value too. These exclude cash, costs, taxes and individual needs.",
    review: "A periodic review can check whether weights have drifted from a chosen allocation; any changes may have trading costs and tax consequences.",
  },
};

function isValidSettings(settings) {
  return settings && typeof settings.enabled === "boolean" &&
    typeof settings.dailyMove === "number" && Number.isFinite(settings.dailyMove) && settings.dailyMove > 0 &&
    typeof settings.maxTer === "number" && Number.isFinite(settings.maxTer) && settings.maxTer > 0;
}

function percent(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${value > 0 ? "+" : ""}${value.toFixed(2)}%` : "-";
}

export default function MarketOverview({ rows, watchlist, loading, error, lang }) {
  const t = COPY[lang];
  const [period, setPeriod] = useState("monthReturn");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState({ enabled: false, dailyMove: "5", maxTer: "1" });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!isValidSettings(parsed)) throw new Error("Invalid alert settings");
      setSettings(parsed);
      setDraft({ enabled: parsed.enabled, dailyMove: String(parsed.dailyMove), maxTer: String(parsed.maxTer) });
    } catch {
      setNotice("storageReadError");
    }
  }, []);

  const overview = useMemo(() => getMarketOverview(rows, period), [rows, period]);
  const watch = useMemo(() => getWatchlistAlerts(rows, watchlist, settings), [rows, watchlist, settings]);
  const missingMetrics = rows.filter((row) => row.ok && watchlist.includes(row.ticker) &&
    (!Number.isFinite(row.dailyReturn) || !Number.isFinite(row.ter))).length;
  const benchmark = overview.benchmark;

  function saveSettings(event) {
    event.preventDefault();
    const next = {
      enabled: draft.enabled,
      dailyMove: Number(draft.dailyMove),
      maxTer: Number(draft.maxTer),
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
    if (asset.ticker === benchmark.ticker) return asset.date && Number.isFinite(asset.row?.[period]) ? t.reference : t.missing;
    const value = asset.row?.[period];
    const reference = benchmark.row?.[period];
    if (!asset.date || asset.date !== benchmark.date || !Number.isFinite(value) || !Number.isFinite(reference)) return t.missing;
    const difference = value - reference;
    return difference > 1 ? t.ahead : difference < -1 ? t.behind : t.similar;
  }

  return (
    <section className="marketOverview" aria-labelledby="market-overview-title">
      <div className="marketHeading">
        <div><h2 id="market-overview-title">{t.title}</h2><p>{t.intro}</p></div>
        <label className="marketPeriod">{t.period}
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            {Object.entries(t.periods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <p className="marketCaveat">{t.caveat}</p>
      {(loading || error) && <p className="marketNotice" role="status">{error ? t.error : t.partial}</p>}
      <p className="marketSummary">
        {overview.ranked.length
          ? overview.ranked[0].row[period] === overview.ranked[overview.ranked.length - 1].row[period]
            ? t.tie(t.periods[period])
            : t.summary(t.assets[overview.ranked[0].key], t.assets[overview.ranked[overview.ranked.length - 1].key], t.periods[period])
          : t.insufficient}
      </p>
      <div className="marketCards">
        {overview.assets.map((asset) => (
          <article className="marketCard" key={asset.ticker}>
            <h3>{t.assets[asset.key]}</h3>
            <p className="marketTicker">{asset.ticker} · {t.date}: {asset.date || t.missing}</p>
            <dl>
              {Object.entries(t.periods).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{percent(asset.row?.[key])}</dd></div>)}
              <div><dt>{t.rvol}</dt><dd>{Number.isFinite(asset.row?.relativeVolume) ? `${asset.row.relativeVolume.toFixed(2)}x` : "-"}</dd></div>
            </dl>
            <p className="marketRelative">{t.relative}: <strong>{asset.row ? relativeLabel(asset) : t.missing}</strong></p>
          </article>
        ))}
      </div>
      <details className="marketDetails"><summary>{t.why}</summary><p>{t.method}</p></details>
      <div className="marketSections">
        <section className="marketSection">
          <h3>{t.alerts}</h3>
          <p>{t.alertsHelp}</p>
          <form onSubmit={saveSettings} className="alertSettings">
            <label className="alertToggle"><input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} /> {t.enable}</label>
            <label>{t.move}<input type="number" min="0.01" step="any" value={draft.dailyMove} onChange={(event) => setDraft({ ...draft, dailyMove: event.target.value })} /></label>
            <label>{t.expense}<input type="number" min="0.01" step="any" value={draft.maxTer} onChange={(event) => setDraft({ ...draft, maxTer: event.target.value })} /></label>
            <button type="submit" className="button">{t.save}</button>
          </form>
          {notice && <p role="status" className="marketNotice">{t[notice]}</p>}
          {!settings.enabled ? <p>{t.disabled}</p> : !watchlist.length ? <p>{t.emptyWatchlist}</p> : (
            <div aria-live="polite">
              <p>{t.activeSettings(settings.dailyMove, settings.maxTer)}</p>
              {watch.alerts.length ? <ul>{watch.alerts.map((alert) => (
                <li key={`${alert.ticker}-${alert.type}`}><strong>{alert.ticker}</strong>: {alert.type === "dailyMove" ? `${t.dailyAlert} ${percent(alert.value)}` : `${t.terAlert} ${alert.value.toFixed(2)}%`} · {t.date}: {alert.date || t.missing}</li>
              ))}</ul> : <p>{t.noAlerts}</p>}
              {watch.unavailable.length > 0 && <p className="marketNotice">{t.unavailable(watch.unavailable.length)}</p>}
              {missingMetrics > 0 && <p className="marketNotice">{t.missingMetrics(missingMetrics)}</p>}
            </div>
          )}
        </section>
        <section className="marketSection">
          <h3>{t.education}</h3>
          <p>{t.basics}</p>
          <p>{t.checklist}</p>
          <p>{t.practical}</p>
          <details className="marketDetails"><summary>{t.examplesTitle}</summary><p>{t.examples}</p><p>{t.review}</p></details>
        </section>
      </div>
    </section>
  );
}
