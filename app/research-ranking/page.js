"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { Table } from "../../components/ui/table.js";
import { exploratoryRanking, prepareExploratoryHistory } from "../../lib/exploratory-ranking.js";
import { ALL_FAMOUS_ETF_TICKERS } from "../../lib/etfs.js";
import { shiftMonth, TOP } from "../../lib/strong-buy-features.js";
import Navigation from "../navigation.js";
import LoadingIndicator from "../loading-indicator.js";

const PAGE_SIZE = 50;

export default function ResearchRankingPage() {
  const [lang, setLang] = useState("it");
  const [mode, setMode] = useState("next");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const controllerRef = useRef(null);
  const text = (italian, english) => lang === "en" ? english : italian;

  async function load(refresh) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const refreshTickers = new Set(refresh ? (data?.failures || []).map((item) => item.ticker) : []);
    setData(null);
    setError("");
    setProgress(0);
    setLoading(true);
    async function get(url) {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
      return body;
    }
    try {
      const fx = await get(`/api/portfolio-rates${refresh ? "?refresh=1" : ""}`);
      if (!Array.isArray(fx.rates) || !fx.rates.length) throw new Error("Storico cambi BCE non disponibile");
      const entries = [], failures = [];
      const asOf = new Date().toISOString().slice(0, 10);
      const from = `${shiftMonth(asOf.slice(0, 7), -13)}-01`;
      let cursor = 0, done = 0;
      await Promise.all(Array.from({ length: 3 }, async () => {
        while (cursor < ALL_FAMOUS_ETF_TICKERS.length && !controller.signal.aborted) {
          const ticker = ALL_FAMOUS_ETF_TICKERS[cursor++];
          try {
            const query = new URLSearchParams({ ticker, includeMissingAdjusted: "1", from });
            if (refreshTickers.has(ticker)) query.set("refresh", "1");
            else query.set("archiveOnly", "1");
            const history = await get(`/api/history?${query}`);
            if (history.ticker !== ticker) throw new Error("Ticker nella risposta non corrispondente");
            entries.push(prepareExploratoryHistory(history, fx.rates, asOf));
          } catch (issue) {
            if (controller.signal.aborted || issue.name === "AbortError") throw issue;
            failures.push({ ticker, detail: issue.message || String(issue) });
          }
          done++;
          if (done % 25 === 0 || done === ALL_FAMOUS_ETF_TICKERS.length) {
            setProgress(done);
            setData({ entries: [...entries], failures: [...failures], rateDate: fx.latest, asOf });
          }
        }
      }));
    } catch (issue) {
      if (!controller.signal.aborted && issue.name !== "AbortError") setError(issue.message || String(issue));
    } finally {
      if (controllerRef.current === controller) setLoading(false);
    }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ui-lang");
      if (saved === "it" || saved === "en") setLang(saved);
    } catch (issue) {
      setStorageError(issue.message || String(issue));
    }
    load(false);
    return () => controllerRef.current?.abort();
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const calculation = useMemo(() => {
    if (!data) return null;
    try {
      return { result: exploratoryRanking(data.entries, data.asOf, mode, data.failures) };
    } catch (issue) {
      return { error: issue.message || String(issue) };
    }
  }, [data, mode]);
  const result = calculation?.result;
  const number = (value) => (value * 100).toFixed(2);
  const searchTerm = search.trim().toLowerCase();
  const matches = (result?.ranked || []).map((row, index) => ({ row, index }))
    .filter(({ row }) => !searchTerm || `${row.ticker} ${row.name || ""}`.toLowerCase().includes(searchTerm));
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = matches.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return <main className="page researchRankingPage">
    <Navigation lang={lang} active="research-ranking" />
    <header className="researchRankingHero">
      <div>
        <p className="researchRankingEyebrow">{text("Ricerca sperimentale", "Experimental research")}</p>
        <h1 className="title">{text("Volatilità + momentum", "Volatility + momentum")}</h1>
        <p className="subtitle">{text("Un confronto mensile tra ETF, non un segnale di acquisto.", "A monthly ETF comparison, not a buy signal.")}</p>
      </div>
      <Button type="button" variant="outline" className="button" disabled={loading || (data && !data.failures.length && !error)} onClick={() => load(Boolean(data))}>
        {data ? text("Carica / aggiorna archivi non disponibili", "Load / refresh unavailable archives") : text("Riprova", "Retry")}
      </Button>
    </header>

    <section className="researchRankingNotice" aria-label={text("Limiti della ricerca", "Research limitations")}>
      <strong>{text("Nessuna capacità predittiva dimostrata", "Predictive ability has not been demonstrated")}</strong>
      <p>{text("La variante è stata individuata a posteriori su dati già osservati. Il punteggio è una posizione relativa, non una probabilità di guadagno né un consiglio finanziario.", "This variant was identified after inspecting historical results. Its score is a relative position, not a probability of profit or financial advice.")}</p>
    </section>

    <section className="seasonOverview researchRankingMethod" aria-labelledby="research-method-title">
      <h2 id="research-method-title">{text("Come viene calcolato", "How it is calculated")}</h2>
      <div className="researchRankingFormula"><strong>75%</strong> {text("bassa volatilità", "low volatility")} <span>+</span> <strong>25%</strong> momentum 12–1</div>
      <p>{text("Per ciascun ETF calcoliamo le due misure, le confrontiamo con quelle degli altri ETF ammessi e assegniamo un percentile: più alto significa volatilità più bassa o momentum più alto. Il punteggio è 0,75 × percentile volatilità + 0,25 × percentile momentum, su scala 0–100. I primi cinque sono evidenziati.", "For each ETF we calculate both measures and compare them with the other eligible ETFs: a higher percentile means lower volatility or higher momentum. The score is 0.75 × volatility percentile + 0.25 × momentum percentile, on a 0–100 scale. The top five are highlighted.")}</p>
      <details className="combinedMethod">
        <summary>{text("Formula, dati e confronto storico", "Formula, data and historical comparison")}</summary>
        <p>{text("Volatilità: deviazione standard dei 60 rendimenti logaritmici giornalieri più recenti, non annualizzata. Momentum 12–1: chiusura dell'ETF alla fine del mese precedente a quello appena concluso divisa per la chiusura di 11 mesi prima, meno uno. Si esclude quindi l'ultimo mese dal momentum.", "Volatility: standard deviation of the latest 60 daily log returns, not annualized. Momentum 12–1: the ETF close at the end of the month before the latest month divided by the close 11 months earlier, minus one. The latest month is therefore excluded from momentum.")}</p>
        <p>{text("A parità di valore, il percentile usa la posizione media: (numero di ETF inferiori + metà degli ETF uguali) / numero di ETF ammessi. Per la volatilità si confronta il valore negativo della volatilità; per il momentum si confronta il rendimento. A parità di punteggio prevale il ticker in ordine alfabetico. I percentili cambiano se cambia l'insieme degli ETF ammessi.", "For ties, percentile uses the mid-rank: (number of lower ETFs + half the number of equal ETFs) / number of eligible ETFs. The volatility comparison uses the negative of volatility; the momentum comparison uses the return. Equal scores are ordered alphabetically by ticker. Percentiles change when the eligible universe changes.")}</p>
        <p>{text("Sono considerati tutti gli ETF del catalogo dello screener, inclusi strumenti simili e, dove presenti, a leva o inversi: classi diverse hanno rischi diversi. Prezzi Yahoo rettificati convertiti in euro con cambio BCE alla data o nei sette giorni precedenti. Servono almeno 61 chiusure recenti valide e le chiusure dei due mesi necessari al momentum. La stagionalità non entra nel punteggio né è richiesta per l'ammissione.", "The entire screener catalog is considered, including similar instruments and, where present, leveraged or inverse funds: different asset classes have different risks. Yahoo adjusted prices are converted to euros using ECB rates on the date or within the previous seven days. At least 61 valid recent closes and the two monthly closes needed for momentum are required. Seasonality is neither scored nor required for eligibility.")}</p>
        <p>{text("Il precedente test retrospettivo sui soli 45 ETF, con criteri di ammissione diversi, ha registrato 162 selezioni positive su 235 (68,94%), contro 158 su 235 (67,23%) per la sola bassa volatilità. Questi risultati non validano né si trasferiscono al catalogo esteso o alla classifica provvisoria. Le osservazioni sono correlate, il periodo era già noto e la variante è stata scelta a posteriori.", "The previous retrospective test on only 45 ETFs, with different eligibility criteria, recorded 162 positive selections out of 235 (68.94%), versus 158 out of 235 (67.23%) for low volatility alone. These results do not validate or transfer to the expanded catalog or the provisional ranking. Observations are correlated, the period was already known, and the variant was chosen post hoc.")}</p>
      </details>
    </section>

    <section className="seasonOverview" aria-labelledby="research-ranking-title">
      <div className="marketPageHeader">
        <div>
          <h2 id="research-ranking-title">{text("Classifica sperimentale", "Experimental ranking")}</h2>
          <p className="hint">{text("Intero catalogo dello screener; non è la classifica combinata della pagina stagionalità.", "Entire screener catalog; this is not the seasonality page's combined ranking.")}</p>
        </div>
        <label className="researchRankingSelect">{text("Periodo", "Period")}
          <select value={mode} onChange={(event) => { setMode(event.target.value); setPage(1); }}>
            <option value="current">{text("Mese corrente · ricostruzione", "Current month · reconstruction")}</option>
            <option value="next">{text("Mese successivo · provvisoria", "Next month · provisional")}</option>
          </select>
        </label>
      </div>
      <p className="seasonResearchNotice">{mode === "current"
        ? text("Ricostruzione con i dati anteriori al primo giorno del mese corrente: non prova che la classifica fosse stata salvata allora. La prima chiusura del mese potrebbe essere già passata.", "Reconstruction using data before the first day of the current month: it does not prove that the ranking was saved then. The first close of the month may already have passed.")
        : text("Usa i dati disponibili prima di oggi UTC, anche a inizio mese, e può cambiare fino alla chiusura. Questa tempistica non è stata validata nel backtest.", "Uses data available before today UTC, even early in the month, and can change until month-end. This timing was not validated by the backtest.")}</p>
      {loading && <LoadingIndicator>{text("Verifica degli archivi", "Checking archives")} {progress}/{ALL_FAMOUS_ETF_TICKERS.length}</LoadingIndicator>}
      {loading && data && <p role="status">{text("Classifica parziale: percentili e posizioni cambieranno durante il caricamento.", "Partial ranking: percentiles and positions will change while loading.")}</p>}
      {storageError && <p className="error" role="alert">{text("Preferenza lingua non disponibile", "Language preference unavailable")}: {storageError}</p>}
      {error && <p className="error" role="alert">{text("Dati non disponibili", "Data unavailable")}: {error}</p>}
      {calculation?.error && <p className="error" role="alert">{text("Calcolo non disponibile", "Calculation unavailable")}: {calculation.error}</p>}
      {result && <>
        <p className="hint">{text("Mese", "Month")}: <strong>{result.targetMonth}</strong> · {text("chiusure anteriori al", "closes before")} {mode === "current" ? `${result.targetMonth}-01` : result.asOf} UTC · {text("ETF ammessi", "Eligible ETFs")}: {result.eligible}/{ALL_FAMOUS_ETF_TICKERS.length} · {text("ultimo cambio BCE", "latest ECB rate")}: {data.rateDate || "–"}</p>
        {result.eligible > 1 && result.eligible < 12 && <p className="seasonResearchNotice">{text("Pochi ETF confrontabili: i percentili sono particolarmente instabili.", "Few comparable ETFs: percentiles are especially unstable.")}</p>}
        {result.excluded.length > 0 && <details className="combinedExcluded">
          <summary>{text("ETF esclusi o non disponibili", "Excluded or unavailable ETFs")} ({result.excluded.length})</summary>
          <p>{text("I percentili usano solo gli ETF ammessi. Gli archivi mancanti o vecchi non vengono scaricati automaticamente: usa il pulsante in alto per richiederli. Storici insufficienti restano esclusi.", "Percentiles use eligible ETFs only. Missing or stale archives are not downloaded automatically: use the button above to request them. Insufficient histories remain excluded.")}</p>
          <p>{text("Il caricamento degli archivi mancanti può richiedere molte richieste al fornitore e diversi minuti.", "Loading missing archives may require many provider requests and several minutes.")}</p>
          <ul>{result.excluded.map((item) => <li key={item.ticker}><strong>{item.ticker}</strong>: {item.detail}</li>)}</ul>
        </details>}
        {!result.ranked.length ? <p role="status">{text("Classifica non disponibile: servono almeno due ETF con dati confrontabili.", "Ranking unavailable: at least two ETFs with comparable data are required.")}</p>
          : <>
            <label className="researchRankingSelect researchRankingSearch">{text("Cerca per nome o ticker", "Search by name or ticker")}
              <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            </label>
            <p className="hint">{text("ETF corrispondenti", "Matching ETFs")}: {matches.length} / {result.ranked.length}</p>
            {shown.length ? <div className="tableWrap researchRankingTable" role="region" tabIndex={0} aria-label={text("Classifica sperimentale, scorri orizzontalmente", "Experimental ranking, scroll horizontally")}>
            <Table className="miniTable"><thead><tr>
              <th scope="col">#</th><th scope="col">{text("Strumento", "Instrument")}</th><th scope="col">{text("Punteggio", "Score")}</th>
              <th scope="col">{text("Volatilità giornaliera", "Daily volatility")}</th><th scope="col">{text("Percentile bassa volatilità", "Low-volatility percentile")}</th>
              <th scope="col">Momentum 12–1</th><th scope="col">{text("Percentile momentum", "Momentum percentile")}</th><th scope="col">{text("Ultima seduta usata", "Last session used")}</th><th scope="col">Snapshot Yahoo</th>
            </tr></thead><tbody>{shown.map(({ row, index }) => <tr key={row.ticker} className={index < TOP ? "researchRankingTop" : ""}>
              <td>{index + 1}</td><td><strong>{row.name || text("Nome non disponibile", "Name unavailable")}</strong><br /><span className="hint">{row.ticker}{index < TOP ? ` · ${text("primi cinque", "top five")}` : ""}</span></td>
              <td><strong>{number(row.score)}</strong> / 100</td><td>{number(-row.lowVol)}%</td><td>{number(row.volatilityPercentile)}</td>
              <td>{number(row.momentum12)}%</td><td>{number(row.momentumPercentile)}</td><td>{row.lastPriceDate}</td><td>#{row.archive.id}<br /><span className="hint">{row.archive.fetchedAt.slice(0, 10)}</span></td>
            </tr>)}</tbody></Table>
            </div> : <p>{text("Nessun ETF corrisponde alla ricerca.", "No ETFs match the search.")}</p>}
            {pageCount > 1 && <nav className="tablePagination" aria-label={text("Pagine classifica sperimentale", "Experimental ranking pages")}>
              <button type="button" className="button small" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{text("Precedente", "Previous")}</button>
              <span>{text("Pagina", "Page")} {currentPage} / {pageCount}</span>
              <button type="button" className="button small" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{text("Successiva", "Next")}</button>
            </nav>}
          </>}
      </>}
    </section>
  </main>;
}
