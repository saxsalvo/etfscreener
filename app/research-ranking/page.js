"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { Table } from "../../components/ui/table.js";
import { exploratoryRanking } from "../../lib/exploratory-ranking.js";
import { TICKERS, TOP } from "../../lib/strong-buy-features.js";
import Navigation from "../navigation.js";
import LoadingIndicator from "../loading-indicator.js";

export default function ResearchRankingPage() {
  const [lang, setLang] = useState("it");
  const [mode, setMode] = useState("current");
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
      const histories = [], failures = [];
      let cursor = 0, done = 0;
      await Promise.all(Array.from({ length: 3 }, async () => {
        while (cursor < TICKERS.length && !controller.signal.aborted) {
          const ticker = TICKERS[cursor++];
          try {
            const query = new URLSearchParams({ ticker, includeMissingAdjusted: "1" });
            if (refresh) query.set("refresh", "1");
            const history = await get(`/api/history?${query}`);
            if (history.ticker !== ticker) throw new Error("Ticker nella risposta non corrispondente");
            histories.push(history);
          } catch (issue) {
            if (controller.signal.aborted || issue.name === "AbortError") throw issue;
            failures.push({ ticker, detail: issue.message || String(issue) });
          }
          setProgress(++done);
        }
      }));
      if (!controller.signal.aborted) {
        setData({ histories, failures, rates: fx.rates, rateDate: fx.latest, asOf: new Date().toISOString().slice(0, 10) });
      }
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
      return { result: exploratoryRanking(data.histories, data.rates, data.asOf, mode, data.failures) };
    } catch (issue) {
      return { error: issue.message || String(issue) };
    }
  }, [data, mode]);
  const result = calculation?.result;
  const number = (value) => (value * 100).toFixed(2);

  return <main className="page researchRankingPage">
    <Navigation lang={lang} active="research-ranking" />
    <header className="researchRankingHero">
      <div>
        <p className="researchRankingEyebrow">{text("Ricerca sperimentale", "Experimental research")}</p>
        <h1 className="title">{text("Volatilità + momentum", "Volatility + momentum")}</h1>
        <p className="subtitle">{text("Un confronto mensile tra ETF, non un segnale di acquisto.", "A monthly ETF comparison, not a buy signal.")}</p>
      </div>
      <Button type="button" variant="outline" className="button" disabled={loading} onClick={() => load(true)}>
        {text("Aggiorna archivi", "Refresh archives")}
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
        <p>{text("L'universo è quello fisso dei 45 ETF della ricerca, prevalentemente azionari e anche simili fra loro. Prezzi Yahoo rettificati convertiti in euro con cambio BCE alla data o nei sette giorni precedenti. Sono richiesti almeno 201 prezzi recenti, i mesi storici necessari e cinque osservazioni valide dello stesso mese in anni precedenti, come nel confronto originale: la stagionalità determina l'ammissibilità, ma non il punteggio.", "The fixed research universe contains 45 ETFs, mostly equities, some with similar exposures. Yahoo adjusted prices are converted to euros using ECB rates on the date or within the previous seven days. At least 201 recent prices, the required historical months and five valid observations of the same month in earlier years are required, as in the original comparison: seasonality affects eligibility, not the score.")}</p>
        <p>{text("Nel periodo gennaio 2023–novembre 2026 la variante individuata a posteriori ha registrato 162 selezioni positive su 235 (68,94%), contro 158 su 235 (67,23%) per la sola bassa volatilità; rendimento medio mensile dei portafogli 0,94% contro 0,95%, con costo ipotetico totale 0,10%. I 235 casi coprono 47 mesi, non sono indipendenti e il periodo era già noto. Prezzi revisionati, ETF sopravvissuti e ricerca di molte varianti limitano il risultato; tasse e altri costi sono esclusi.", "From January 2023 to November 2026 the post-hoc variant had 162 positive selections out of 235 (68.94%), versus 158 out of 235 (67.23%) for low volatility alone; average monthly portfolio return was 0.94% versus 0.95%, including an assumed total 0.10% trading cost. The 235 cases cover 47 months, are not independent and the period had already been inspected. Revised prices, surviving funds and trying many variants limit the result; taxes and other costs are excluded.")}</p>
      </details>
    </section>

    <section className="seasonOverview" aria-labelledby="research-ranking-title">
      <div className="marketPageHeader">
        <div>
          <h2 id="research-ranking-title">{text("Classifica sperimentale", "Experimental ranking")}</h2>
          <p className="hint">{text("Solo ETF dell'universo testato; non è la classifica combinata della pagina stagionalità.", "Only ETFs in the tested universe; this is not the seasonality page's combined ranking.")}</p>
        </div>
        <label className="researchRankingSelect">{text("Periodo", "Period")}
          <select value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="current">{text("Mese corrente · ricostruzione", "Current month · reconstruction")}</option>
            <option value="next">{text("Mese successivo · provvisoria", "Next month · provisional")}</option>
          </select>
        </label>
      </div>
      <p className="seasonResearchNotice">{mode === "current"
        ? text("Ricostruzione con i dati anteriori al primo giorno del mese corrente: non prova che la classifica fosse stata salvata allora. La prima chiusura del mese potrebbe essere già passata.", "Reconstruction using data before the first day of the current month: it does not prove that the ranking was saved then. The first close of the month may already have passed.")
        : text("Usa il mese corrente ancora aperto e può cambiare fino alla chiusura. La tempistica anticipata non è stata validata nel backtest; di norma diventa disponibile solo negli ultimi giorni del mese.", "Uses the still-open current month and can change until month-end. This earlier timing was not validated by the backtest; it normally becomes available only in the final days of the month.")}</p>
      {loading && <LoadingIndicator>{text("Caricamento degli storici", "Loading histories")} {progress}/{TICKERS.length}</LoadingIndicator>}
      {storageError && <p className="error" role="alert">{text("Preferenza lingua non disponibile", "Language preference unavailable")}: {storageError}</p>}
      {error && <p className="error" role="alert">{text("Dati non disponibili", "Data unavailable")}: {error}</p>}
      {calculation?.error && <p className="error" role="alert">{text("Calcolo non disponibile", "Calculation unavailable")}: {calculation.error}</p>}
      {result && <>
        <p className="hint">{text("Mese", "Month")}: <strong>{result.targetMonth}</strong> · {text("chiusure anteriori al", "closes before")} {mode === "current" ? `${result.targetMonth}-01` : result.asOf} UTC · {text("ETF ammessi", "Eligible ETFs")}: {result.eligible}/{TICKERS.length} · {text("ultimo cambio BCE", "latest ECB rate")}: {data.rateDate || "–"}</p>
        {result.excluded.length > 0 && <details className="combinedExcluded">
          <summary>{text("ETF esclusi o non disponibili", "Excluded or unavailable ETFs")} ({result.excluded.length})</summary>
          <p>{text("I percentili sono calcolati solo sugli ETF ammessi; dati mancanti possono cambiare l'ordine. Aggiorna gli archivi e riprova.", "Percentiles use eligible ETFs only; missing data can change the order. Refresh archives and retry.")}</p>
          <ul>{result.excluded.map((item) => <li key={item.ticker}><strong>{item.ticker}</strong>: {item.detail}</li>)}</ul>
        </details>}
        {!result.ranked.length ? <p role="status">{text("Classifica non disponibile: servono almeno 12 ETF ammessi. Per il mese successivo riprova negli ultimi giorni del mese.", "Ranking unavailable: at least 12 eligible ETFs are required. For next month, retry in the final days of the month.")}</p>
          : <div className="tableWrap researchRankingTable" role="region" tabIndex={0} aria-label={text("Classifica sperimentale, scorri orizzontalmente", "Experimental ranking, scroll horizontally")}>
            <Table className="miniTable"><thead><tr>
              <th scope="col">#</th><th scope="col">{text("Strumento", "Instrument")}</th><th scope="col">{text("Punteggio", "Score")}</th>
              <th scope="col">{text("Volatilità giornaliera", "Daily volatility")}</th><th scope="col">{text("Percentile bassa volatilità", "Low-volatility percentile")}</th>
              <th scope="col">Momentum 12–1</th><th scope="col">{text("Percentile momentum", "Momentum percentile")}</th><th scope="col">{text("Ultima seduta usata", "Last session used")}</th><th scope="col">Snapshot Yahoo</th>
            </tr></thead><tbody>{result.ranked.map((row, index) => <tr key={row.ticker} className={index < TOP ? "researchRankingTop" : ""}>
              <td>{index + 1}</td><td><strong>{row.name || text("Nome non disponibile", "Name unavailable")}</strong><br /><span className="hint">{row.ticker}{index < TOP ? ` · ${text("primi cinque", "top five")}` : ""}</span></td>
              <td><strong>{number(row.score)}</strong> / 100</td><td>{number(-row.lowVol)}%</td><td>{number(row.volatilityPercentile)}</td>
              <td>{number(row.momentum12)}%</td><td>{number(row.momentumPercentile)}</td><td>{row.lastPriceDate}</td><td>#{row.archive.id}<br /><span className="hint">{row.archive.fetchedAt.slice(0, 10)}</span></td>
            </tr>)}</tbody></Table>
          </div>}
      </>}
    </section>
  </main>;
}
