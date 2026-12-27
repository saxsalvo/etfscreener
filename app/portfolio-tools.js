"use client";

import { useState } from "react";
import { Table } from "../components/ui/table.js";
import { compareHistories, projectSavings, rebalanceContributions } from "../lib/portfolio-tools.js";
import { fundFacts } from "../lib/screener-presentation.js";
import useModalFocus from "./use-modal-focus.js";

const LABELS = {
  it: {
    title: "Strumenti di portafoglio",
    disclaimer: "Simulazioni illustrative, non consigli di investimento. I rendimenti futuri non sono garantiti.",
    pac: "Simulatore PAC", initial: "Capitale iniziale", monthly: "Versamento mensile", annualRate: "Rendimento annuo ipotizzato (%)", years: "Anni",
    calculate: "Calcola", contributed: "Versato", projected: "Valore finale ipotetico",
    pacNote: "Versamenti a fine mese, rendimento costante composto mensilmente. Non include tasse, costi, inflazione o stagionalità.",
    rebalance: "Ribilanciamento con nuovi versamenti", current: "Valore attuale", target: "Obiettivo (%)", contribution: "Nuovo versamento",
    allocate: "Calcola versamenti", attainable: "Obiettivi raggiungibili senza vendere.", notAttainable: "Gli obiettivi esatti non sono raggiungibili con questo versamento senza vendere; il contributo è distribuito proporzionalmente alle carenze.",
    add: "Aggiungi asset", remove: "Rimuovi",
    rebalanceNote: "Inserisci valori nella stessa valuta e obiettivi che sommano a 100%. Non considera costi, imposte o quote frazionarie.",
    compare: "Confronto storico", tickers: "Da 2 a 4 ticker del catalogo, separati da virgola", load: "Confronta",
    compareNote: "Chiusure rettificate Yahoo nelle date comuni. In euro si usano cambi BCE contemporanei, indicativi; un cambio mancante blocca il confronto. Esclusi imposte e costi di negoziazione. Il passato non prevede il futuro.",
    period: "Intervallo comune", drawdown: "Drawdown massimo", monthlyDistribution: "Mesi negativi / osservati", monthlyRange: "Mensile min / mediana / max", final: "Base 100 finale",
    ter: "Costo TER ipotetico", terNote: "Stima su capitale iniziale 10.000, rendimento lordo zero e TER invariato, senza versamenti; non sommare ai rendimenti storici perché può essere già incorporato nel prezzo.",
    invalid: "Controlla i valori inseriti: devono essere numerici e rispettare i limiti indicati.", error: "Errore", close: "Chiudi",
  },
  en: {
    title: "Portfolio tools",
    disclaimer: "Illustrative simulations, not investment advice. Future returns are not guaranteed.",
    pac: "Savings plan simulator", initial: "Initial capital", monthly: "Monthly contribution", annualRate: "Assumed annual return (%)", years: "Years",
    calculate: "Calculate", contributed: "Contributed", projected: "Hypothetical final value",
    pacNote: "End-of-month contributions and a constant return compounded monthly. Excludes taxes, costs, inflation and seasonality.",
    rebalance: "Rebalance using new contributions", current: "Current value", target: "Target (%)", contribution: "New contribution",
    allocate: "Calculate contributions", attainable: "Targets are achievable without selling.", notAttainable: "Exact targets cannot be reached with this contribution without selling; contributions are allocated in proportion to shortfalls.",
    add: "Add asset", remove: "Remove",
    rebalanceNote: "Use values in the same currency and targets summing to 100%. Excludes costs, taxes and fractional shares.",
    compare: "Historical comparison", tickers: "2 to 4 catalog tickers, separated by commas", load: "Compare",
    compareNote: "Yahoo adjusted closes on common dates. EUR conversion uses indicative historical ECB rates; missing rates prevent comparison. Taxes and trading costs are excluded. Past performance does not predict the future.",
    period: "Common period", drawdown: "Maximum drawdown", monthlyDistribution: "Negative / observed months", monthlyRange: "Monthly min / median / max", final: "Final base 100",
    ter: "Hypothetical TER cost", terNote: "Estimate on 10,000 initial capital, zero gross return and constant TER, without contributions; do not add to historical returns because fees may already be reflected in prices.",
    invalid: "Check the inputs: values must be numeric and within the stated limits.", error: "Error", close: "Close",
  },
};

const COLORS = ["#145594", "#a52b42", "#087355", "#73478c"];
const number = (value) => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : "-";

export default function PortfolioTools({ rows, lang, onClose }) {
  const modalRef = useModalFocus(onClose);
  const t = LABELS[lang];
  const [inputs, setInputs] = useState({ initial: "1000", monthly: "200", annualRate: "5", years: "10" });
  const [projection, setProjection] = useState(null);
  const [pacError, setPacError] = useState("");
  const [holdings, setHoldings] = useState([{ name: "A", value: "6000", target: "60" }, { name: "B", value: "4000", target: "40" }]);
  const [contribution, setContribution] = useState("500");
  const [rebalance, setRebalance] = useState(null);
  const [rebalanceError, setRebalanceError] = useState("");
  const [tickers, setTickers] = useState("VT, BND");
  const [comparisonCurrency, setComparisonCurrency] = useState("original");
  const [comparison, setComparison] = useState(null);
  const [comparisonError, setComparisonError] = useState("");
  const [loading, setLoading] = useState(false);

  function calculateProjection(event) {
    event.preventDefault();
    try {
      if (Object.values(inputs).some((value) => value.trim() === "")) throw new Error(t.invalid);
      setProjection(projectSavings(Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, Number(value)]))));
      setPacError("");
    } catch {
      setProjection(null);
      setPacError(t.invalid);
    }
  }

  function calculateRebalance(event) {
    event.preventDefault();
    try {
      if (!contribution.trim() || holdings.some((item) => !item.value.trim() || !item.target.trim())) throw new Error(t.invalid);
      setRebalance(rebalanceContributions(holdings.map((item) => ({ value: Number(item.value), target: Number(item.target) })), Number(contribution)));
      setRebalanceError("");
    } catch {
      setRebalance(null);
      setRebalanceError(t.invalid);
    }
  }

  async function loadComparison(event) {
    event.preventDefault();
    const symbols = tickers.split(",").map((value) => value.trim().toUpperCase()).filter(Boolean);
    if (symbols.length < 2 || symbols.length > 4 || new Set(symbols).size !== symbols.length) {
      setComparisonError(t.invalid);
      setComparison(null);
      return;
    }
    setLoading(true);
    setComparison(null);
    setComparisonError("");
    try {
      const histories = await Promise.all(symbols.map(async (ticker) => {
        const response = await fetch(`/api/history?ticker=${encodeURIComponent(ticker)}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(`${ticker}: ${data.error || response.status}`);
        return data;
      }));
      let rates = [];
      if (comparisonCurrency === "EUR") {
        const response = await fetch("/api/portfolio-rates", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        rates = data.rates;
      }
      setComparison(compareHistories(histories, { currency: comparisonCurrency, rates }));
    } catch (error) {
      setComparisonError(error.message);
    } finally {
      setLoading(false);
    }
  }

  const points = comparison?.flatMap((item) => item.normalized) || [];
  const low = Math.min(...points, 100);
  const high = Math.max(...points, 100);

  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div ref={modalRef} tabIndex={-1} className="modal portfolioTools" role="dialog" aria-modal="true" aria-labelledby="portfolio-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modalHead"><h2 id="portfolio-title">{t.title}</h2><button className="button" onClick={onClose}>{t.close}</button></div>
        <p className="hint">{t.disclaimer}</p>
        <details open>
          <summary>{t.pac}</summary>
          <p className="hint">{t.pacNote}</p>
          <form className="toolFields" onSubmit={calculateProjection}>
            {["initial", "monthly", "annualRate", "years"].map((key) => (
              <label key={key}>{t[key]}<input type="number" step={key === "years" ? "1" : "any"} value={inputs[key]} onChange={(event) => { setInputs({ ...inputs, [key]: event.target.value }); setProjection(null); }} /></label>
            ))}
            <button className="button" type="submit">{t.calculate}</button>
          </form>
          {pacError && <p className="error" role="alert">{pacError}</p>}
          {projection && <p>{t.contributed}: <strong>{number(projection.contributions)}</strong> · {t.projected}: <strong>{number(projection.value)}</strong></p>}
        </details>
        <details>
          <summary>{t.rebalance}</summary>
          <p className="hint">{t.rebalanceNote}</p>
          <form onSubmit={calculateRebalance}>
            {holdings.map((item, index) => (
              <div className="toolFields" key={index}>
                <label>Asset<input value={item.name} onChange={(event) => { setHoldings(holdings.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry)); setRebalance(null); }} /></label>
                {["value", "target"].map((key) => <label key={key}>{key === "value" ? t.current : t.target}<input type="number" min="0" step="any" value={item[key]} onChange={(event) => { setHoldings(holdings.map((entry, i) => i === index ? { ...entry, [key]: event.target.value } : entry)); setRebalance(null); }} /></label>)}
                {holdings.length > 2 && <button className="button" type="button" onClick={() => { setHoldings(holdings.filter((_, i) => i !== index)); setRebalance(null); }}>{t.remove}</button>}
              </div>
            ))}
            {holdings.length < 10 && <button className="button" type="button" onClick={() => { setHoldings([...holdings, { name: "", value: "0", target: "0" }]); setRebalance(null); }}>{t.add}</button>}
            <div className="toolFields"><label>{t.contribution}<input type="number" min="0" step="any" value={contribution} onChange={(event) => { setContribution(event.target.value); setRebalance(null); }} /></label><button className="button" type="submit">{t.allocate}</button></div>
          </form>
          {rebalanceError && <p className="error" role="alert">{rebalanceError}</p>}
          {rebalance && <div><p>{rebalance.achievable ? t.attainable : t.notAttainable}</p><ul>{rebalance.allocations.map((value, i) => <li key={i}>{holdings[i].name}: {number(value)}</li>)}</ul></div>}
        </details>
        <details>
          <summary>{t.compare}</summary>
          <p className="hint">{t.compareNote}</p>
          <form className="toolFields" onSubmit={loadComparison}><label>{t.tickers}<input value={tickers} disabled={loading} onChange={(event) => { setTickers(event.target.value); setComparison(null); }} /></label><label>{lang === "it" ? "Valuta del confronto" : "Comparison currency"}<select value={comparisonCurrency} disabled={loading} onChange={(event) => { setComparisonCurrency(event.target.value); setComparison(null); }}><option value="original">{lang === "it" ? "Valuta di quotazione" : "Listing currency"}</option><option value="EUR">EUR</option></select></label><button className="button" type="submit" disabled={loading}>{loading ? "..." : t.load}</button></form>
          {comparisonError && <p className="error" role="alert">{t.error}: {comparisonError}</p>}
          {comparison && <>
            <h3>{lang === "it" ? "Confronto guidato dei fondi" : "Guided fund comparison"}</h3>
            <p className="hint">{lang === "it" ? "Esposizioni indicative; controlla indice, componenti e documenti ufficiali. Dati mancanti non significano caratteristiche uguali. Le valute di quotazione diverse e i gruppi diversi non sono direttamente confrontabili." : "Exposure is indicative; check indexes, holdings and official documents. Missing facts do not mean the characteristics are equal. Different listing currencies and groups are not directly comparable."}</p>
            <div className="portfolioTableWrap"><Table className="portfolioTable">
              <thead><tr><th>ETF</th><th>{lang === "it" ? "Esposizione" : "Exposure"}</th><th>{lang === "it" ? "Distribuzione" : "Distribution"}</th><th>{lang === "it" ? "Replica" : "Replication"}</th><th>TER</th><th>{lang === "it" ? "Valuta quotazione" : "Listing currency"}</th><th>{lang === "it" ? "Fonte e data" : "Source and date"}</th></tr></thead>
              <tbody>{comparison.map((item) => {
                const row = rows.find((candidate) => candidate.ticker === item.ticker);
                const facts = fundFacts(row || { ticker: item.ticker });
                const groups = lang === "it" ? { equity: "Azioni", bonds: "Obbligazioni", gold: "Oro fisico", cash: "Liquidità / titoli brevi", currency: "Valute", other: "Non classificato" } : { equity: "Equities", bonds: "Bonds", gold: "Physical gold", cash: "Cash / short bonds", currency: "Currencies", other: "Unclassified" };
                const unavailable = lang === "it" ? "Non disponibile" : "Unavailable";
                return <tr key={item.ticker}>
                  <th scope="row">{item.ticker}<small className="screenerSubtext">{row?.name || unavailable}</small></th>
                  <td>{groups[facts.group]}</td>
                  <td>{facts.distribution === "accumulation" ? (lang === "it" ? "Accumulazione, da verificare" : "Accumulating, verify") : unavailable}</td>
                  <td>{unavailable}</td><td>{Number.isFinite(row?.ter) ? `${number(row.ter)}%` : unavailable}</td><td>{item.listingCurrency || unavailable}</td>
                  <td>Yahoo · {row?.fetchedAt ? new Date(row.fetchedAt).toLocaleString(lang === "it" ? "it-IT" : "en-US") : unavailable}{facts.source && <> · <a href={facts.source} target="_blank" rel="noreferrer">{lang === "it" ? "Scheda fondo" : "Fund factsheet"}</a> ({lang === "it" ? "data verifica non disponibile" : "verification date unavailable"})</>}</td>
                </tr>;
              })}</tbody>
            </Table></div>
            <p>{t.period}: {comparison[0].dates[0]} — {comparison[0].dates.at(-1)}</p>
            <p className="hint">{comparison.map((item) => `${item.ticker}: ${item.archive ? `#${item.archive.id} · ${item.archive.fetchedAt}` : (lang === "it" ? "archivio non disponibile" : "archive unavailable")}`).join(" | ")}. {lang === "it" ? "Gli snapshot restano invariati fino all'aggiornamento esplicito." : "Snapshots remain unchanged until explicitly updated."}</p>
            <svg className="comparisonChart" viewBox="0 0 600 200" role="img" aria-label={`${t.compare}: ${tickers}`}>
              {comparison.map((item, index) => {
                const step = Math.max(1, Math.ceil(item.normalized.length / 300));
                const sampled = item.normalized.map((value, i) => ({ value, i })).filter((point) => point.i % step === 0 || point.i === item.normalized.length - 1);
                const path = sampled.map((point) => `${point.i / (item.normalized.length - 1) * 590 + 5},${195 - (point.value - low) / (high - low || 1) * 190}`).join(" ");
                return <polyline key={item.ticker} points={path} fill="none" stroke={COLORS[index]} strokeWidth="2" strokeDasharray={index === 0 ? undefined : `${index * 3} 3`} />;
              })}
            </svg>
            <div className="tableWrap"><Table className="miniTable"><thead><tr><th>ETF</th><th>{t.final}</th><th>{t.drawdown}</th><th>{t.monthlyDistribution}</th><th>{t.monthlyRange}</th><th>{t.ter} (5 / 10 / 20)</th></tr></thead><tbody>
              {comparison.map((item, index) => {
                const ter = rows.find((row) => row.ticker === item.ticker)?.ter;
                const sorted = [...item.monthlyReturns].sort((a, b) => a - b);
                const middle = Math.floor(sorted.length / 2);
                const median = sorted.length ? (sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2) : null;
                const range = sorted.length ? [sorted[0], median, sorted.at(-1)].map((value) => `${number(value)}%`).join(" / ") : "-";
                return <tr key={item.ticker}><td><strong style={{ color: COLORS[index] }}>{item.ticker}</strong> ({item.currency || "-"})</td><td>{number(item.normalized.at(-1))}</td><td>{number(item.maxDrawdown)}%</td><td>{item.monthlyReturns.filter((value) => value < 0).length} / {item.monthlyReturns.length}</td><td>{range}</td><td>{Number.isFinite(ter) && ter >= 0 && ter < 100 ? [5, 10, 20].map((years) => number(10000 * (1 - (1 - ter / 100) ** years))).join(" / ") : "-"}</td></tr>;
              })}
            </tbody></Table></div>
            <p className="hint">{t.terNote}</p>
          </>}
        </details>
      </div>
    </div>
  );
}
