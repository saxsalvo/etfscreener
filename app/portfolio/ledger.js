"use client";

import { useEffect, useRef, useState } from "react";
import { Table } from "../../components/ui/table.js";
import { benchmarkReturn, evaluateLedger, ledgerFromCsv, ledgerFromJson, ledgerToCsv, validateLedger } from "../../lib/portfolio-ledger.js";

const LABELS = {
  it: {
    title: "Registro e andamento", intro: "Un registro separato dalla composizione dichiarata sopra. I dati restano in memoria: per conservarli esporta un backup o salva volontariamente una bozza locale da ripristinare.",
    accountName: "Nome conto", addAccount: "Aggiungi conto", accounts: "Conti", remove: "Rimuovi", addTransaction: "Registra operazione", account: "Conto", destination: "Conto di destinazione",
    date: "Data", type: "Operazione", currency: "Valuta dell'operazione", amount: "Importo lordo", ticker: "Ticker Yahoo", quantity: "Quantità", fee: "Commissioni", tax: "Imposte",
    deposit: "Versamento esterno", withdrawal: "Prelievo esterno", buy: "Acquisto", sell: "Vendita", dividend: "Dividendo / provento", feeType: "Commissione", taxType: "Imposta", transfer: "Trasferimento interno",
    help: "Registra prima i versamenti; per acquisti e vendite indica importo totale lordo, quantità, commissioni e imposte nella valuta dell'operazione. I proventi vanno inseriti esplicitamente; imposte sui proventi come operazioni separate. I trasferimenti sono interni e nella stessa valuta. Per operazioni nello stesso giorno conta l'ordine di inserimento.",
    list: "Operazioni registrate", none: "Nessuna operazione registrata.", calculate: "Scarica quotazioni e calcola", loading: "Caricamento…",
    consent: "Su richiesta inviamo al server e a Yahoo i ticker del registro, non conti, quantità, valori o operazioni. Scarichiamo anche i cambi pubblici BCE. Solo ticker presenti nel catalogo; valute non disponibili o prezzi mancanti bloccano il calcolo.",
    method: "XIRR annualizzato e rendimento ponderato nel tempo cumulato in EUR su tutti i conti. Il rendimento temporale considera i versamenti e prelievi all'inizio della giornata; proventi, imposte e commissioni vanno registrati. I prezzi di chiusura Yahoo sono ricostruiti su base nominale per gli split segnalati; non si usano prezzi rettificati per dividendi, evitando di contarli due volte. I cambi BCE sono indicativi.",
    limitations: "Inserisci tutta la storia, comprese liquidità iniziali e distribuzioni. Sono gestiti solo gli split con rapporto Yahoo disponibile: verifica quantità e frazioni con il broker. Altri eventi societari, conversioni e trasferimenti di titoli non sono gestiti; dati o rapporti mancanti bloccano il calcolo. Non è un rendiconto fiscale.",
    noIrr: "XIRR non disponibile: servono flussi compatibili e date distinte; flussi con più cambi di segno possono avere più soluzioni.", value: "Valore complessivo", performance: "XIRR annualizzato", chart: "Valore mensile del portafoglio in euro", holdings: "Valori per strumento",
    rebalance: "Confronto con obiettivi liberi", targetHelp: "Indica gli obiettivi per ogni ticker e per tutta la liquidità; devono sommare a 100%. Le differenze sono descrittive, non ordini di acquisto o vendita.", target: "Obiettivo %", actual: "Peso attuale", delta: "Differenza (pp)", cash: "Liquidità", invalidTargets: "Inserisci obiettivi da 0 a 100 che sommano a 100%.",
    exportJson: "Esporta backup JSON", exportCsv: "Esporta registro CSV", import: "Importa registro CSV o JSON", importHelp: "L'importazione sostituisce conti e operazioni del registro, non le posizioni dichiarate sopra.", replace: "Sostituire tutti i conti e le operazioni del registro?", imported: "Registro importato.", error: "Errore", invalidFile: "File non valido o troppo grande (massimo 2 MB). Nessun dato sostituito.", pdf: "PDF Fineco e Trade Republic: supporto da sviluppare e verificare sugli esempi anonimizzati.",
  },
  en: {
    title: "Ledger and performance", intro: "A separate ledger from the declared positions above. Data stays in memory: export a backup or explicitly save a local draft to restore it.",
    accountName: "Account name", addAccount: "Add account", accounts: "Accounts", remove: "Remove", addTransaction: "Record transaction", account: "Account", destination: "Destination account",
    date: "Date", type: "Transaction", currency: "Transaction currency", amount: "Gross amount", ticker: "Yahoo ticker", quantity: "Quantity", fee: "Fees", tax: "Taxes",
    deposit: "External deposit", withdrawal: "External withdrawal", buy: "Purchase", sell: "Sale", dividend: "Dividend / income", feeType: "Fee", taxType: "Tax", transfer: "Internal transfer",
    help: "Record deposits first; for purchases and sales enter gross total, quantity, fees and taxes in the transaction currency. Enter distributions explicitly; record distribution taxes separately. Transfers are internal and in the same currency. For transactions on the same day insertion order applies.",
    list: "Recorded transactions", none: "No recorded transactions.", calculate: "Download prices and calculate", loading: "Loading…",
    consent: "On request, ledger tickers are sent to the server and Yahoo, but accounts, quantities, values and transactions are not. Public ECB rates are also downloaded. Catalog tickers only; missing currencies or prices prevent calculation.",
    method: "Annualized XIRR and cumulative time-weighted return in EUR across accounts. Time weighting assumes external flows occur at the start of the day; record distributions, taxes and fees. Yahoo closes are reconstructed to historical nominal prices using reported splits; dividend-adjusted prices are not used to avoid counting distributions twice. ECB reference rates are indicative.",
    limitations: "Enter the complete history, including initial cash and distributions. Only splits with a Yahoo ratio are handled: check units and fractional shares with your broker. Other corporate actions, currency conversions and security transfers are unsupported; missing data or ratios block calculation. This is not a tax report.",
    noIrr: "XIRR unavailable: compatible flows on distinct dates are required; multiple sign changes can produce multiple solutions.", value: "Total value", performance: "Annualized XIRR", chart: "Monthly portfolio value in euros", holdings: "Value by instrument",
    rebalance: "Compare with custom targets", targetHelp: "Enter targets for each ticker and all cash; they must add to 100%. Differences are descriptive, not instructions to buy or sell.", target: "Target %", actual: "Current weight", delta: "Difference (pp)", cash: "Cash", invalidTargets: "Enter targets between 0 and 100 that add to 100%.",
    exportJson: "Export JSON backup", exportCsv: "Export ledger CSV", import: "Import CSV or JSON ledger", importHelp: "Import replaces ledger accounts and transactions, not the declared positions above.", replace: "Replace all ledger accounts and transactions?", imported: "Ledger imported.", error: "Error", invalidFile: "Invalid or oversized file (maximum 2 MB). No data was replaced.", pdf: "Fineco and Trade Republic PDFs: support awaits development and verification using anonymized examples.",
  },
};

const emptyLedger = () => ({ version: 1, accounts: [], transactions: [] });
const today = () => new Date().toISOString().slice(0, 10);
const emptyTransaction = () => ({ account: "", date: today(), type: "deposit", currency: "EUR", amount: "", ticker: "", quantity: "", fee: "", tax: "", toAccount: "" });
const id = () => crypto.randomUUID();
const money = (value) => new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR" }).format(value);

export default function PortfolioLedger({ lang, onDirtyChange }) {
  const t = LABELS[lang];
  const [ledger, setLedger] = useState(emptyLedger);
  const [name, setName] = useState("");
  const [form, setForm] = useState(emptyTransaction);
  const [result, setResult] = useState(null);
  const [targets, setTargets] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [compareBenchmark, setCompareBenchmark] = useState(false);
  const [benchmark, setBenchmark] = useState(null);
  const [benchmarkError, setBenchmarkError] = useState("");
  const [savedLedger, setSavedLedger] = useState(() => JSON.stringify(emptyLedger()));
  const revision = useRef(0);

  useEffect(() => {
    const pendingForm = name.trim() || form.amount || form.ticker || form.quantity || form.fee || form.tax || form.toAccount || form.type !== "deposit";
    onDirtyChange(Boolean(pendingForm) || JSON.stringify(ledger) !== savedLedger);
  }, [ledger, savedLedger, name, form, onDirtyChange]);

  function localDraft(action) {
    const key = "portfolio-ledger-draft-v1";
    try {
      if (action === "save") {
        const text = JSON.stringify(validateLedger(ledger));
        localStorage.setItem(key, text);
        setSavedLedger(JSON.stringify(ledger));
      } else if (action === "restore") {
        const text = localStorage.getItem(key);
        if (!text) throw new Error(lang === "it" ? "Nessuna bozza salvata" : "No saved draft");
        const restored = ledgerFromJson(text);
        if (JSON.stringify(ledger) !== savedLedger && !window.confirm(t.replace)) return;
        replaceLedger(restored);
        setSavedLedger(JSON.stringify(restored));
        setForm(emptyTransaction());
      } else {
        if (!window.confirm(lang === "it" ? "Eliminare la bozza del registro da questo browser?" : "Delete the ledger draft from this browser?")) return;
        localStorage.removeItem(key);
        setSavedLedger(JSON.stringify(emptyLedger()));
      }
      setError("");
      setMessage(lang === "it" ? "Operazione sulla bozza completata." : "Draft operation completed.");
    } catch (e) { setError(e.message); }
  }

  function replaceLedger(next) {
    revision.current += 1;
    setLedger(next);
    setResult(null);
    setBenchmark(null);
    setBenchmarkError("");
    setTargets({});
    setError("");
    setMessage("");
  }

  function addAccount(event) {
    event.preventDefault();
    try {
      replaceLedger(validateLedger({ ...ledger, accounts: [...ledger.accounts, { id: id(), name }] }));
      setName("");
    } catch (e) { setError(e.message); }
  }

  function addTransaction(event) {
    event.preventDefault();
    try {
      const next = validateLedger({ ...ledger, transactions: [...ledger.transactions, { ...form, id: id() }] });
      replaceLedger(next);
      setForm({ ...emptyTransaction(), account: form.account, currency: form.currency });
    } catch (e) { setError(e.message); }
  }

  function download(kind) {
    try {
      const text = kind === "json" ? JSON.stringify(validateLedger(ledger), null, 2) : ledgerToCsv(ledger);
      const url = URL.createObjectURL(new Blob([kind === "csv" ? "\uFEFF" : "", text], { type: kind === "csv" ? "text/csv;charset=utf-8" : "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `registro-portafoglio.${kind}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
    } catch (e) { setError(e.message); }
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    const currentRevision = revision.current;
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error("size");
      const text = await file.text();
      const next = file.name.toLowerCase().endsWith(".json") ? ledgerFromJson(text) : ledgerFromCsv(text);
      if (revision.current !== currentRevision) throw new Error("changed");
      if ((ledger.accounts.length || ledger.transactions.length) && !window.confirm(t.replace)) return;
      replaceLedger(next);
      setForm(emptyTransaction());
      setMessage(t.imported);
    } catch (e) { setError(e.message === "changed" ? (lang === "it" ? "Il registro è cambiato durante l'importazione; riprova." : "The ledger changed during import; try again.") : t.invalidFile); }
  }

  async function calculate() {
    const currentRevision = revision.current;
    setLoading(true);
    setError("");
    setResult(null);
    setBenchmark(null);
    setBenchmarkError("");
    try {
      const data = validateLedger(ledger);
      if (!data.transactions.length) throw new Error(t.none);
      const tickers = [...new Set(data.transactions.filter((item) => item.ticker).map((item) => item.ticker))];
      if (tickers.length > 30) throw new Error(lang === "it" ? "Il calcolo supporta al massimo 30 ticker." : "Calculation supports at most 30 tickers.");
      const get = async (url, label) => {
        const response = await fetch(url, { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(`${label}: ${body.error || `HTTP ${response.status}`}`);
        return body;
      };
      const histories = await Promise.all(tickers.map(async (ticker) => [ticker, await get(`/api/history?ticker=${encodeURIComponent(ticker)}`, ticker)]));
      const byTicker = Object.fromEntries(histories);
      let rates = data.transactions.some((item) => item.currency !== "EUR") ? (await get("/api/portfolio-rates", "BCE")).rates : [];
      const analysis = evaluateLedger(data, byTicker, rates, today());
      if (revision.current !== currentRevision) throw new Error(lang === "it" ? "Il registro è cambiato durante il calcolo; riprova." : "The ledger changed during calculation; try again.");
      setResult({ ...analysis, archives: histories.map(([ticker, history]) => ({ ticker, archive: history.archive })) });
      if (compareBenchmark && analysis.twrStart) {
        try {
          const reference = byTicker.SPY || await get("/api/history?ticker=SPY", "SPY");
          if (reference.currency !== "EUR" && !rates.length) rates = (await get("/api/portfolio-rates", "BCE")).rates;
          if (revision.current !== currentRevision) throw new Error(lang === "it" ? "Il registro è cambiato durante il calcolo; riprova." : "The ledger changed during calculation; try again.");
          setBenchmark(benchmarkReturn(reference, rates, analysis.twrStart, today()));
        } catch (e) { if (revision.current === currentRevision) setBenchmarkError(e.message); }
      }
      setTargets({});
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  const trade = form.type === "buy" || form.type === "sell";
  const targetRows = result ? [...Object.entries(result.latest.assets), [t.cash, result.latest.cash]] : [];
  const targetsValid = targetRows.length > 0 && result.latest.value > 0 && targetRows.every(([key]) => targets[key] !== undefined && targets[key] !== "" && Number.isFinite(Number(targets[key])) && Number(targets[key]) >= 0 && Number(targets[key]) <= 100) &&
    Math.abs(targetRows.reduce((sum, [key]) => sum + Number(targets[key]), 0) - 100) < 0.001;
  const points = result?.states || [];
  const min = Math.min(...points.map((point) => point.value), 0);
  const max = Math.max(...points.map((point) => point.value), 1);

  return <section className="portfolioSection" aria-labelledby="ledger-title">
    <h2 id="ledger-title">{t.title}</h2><p>{t.intro}</p>
    <p className="hint">{lang === "it" ? "Le quotazioni provengono dall'archivio locale e possono essere meno recenti: aggiornalo esplicitamente prima del calcolo." : "Prices come from the local archive and may be stale: explicitly refresh it before calculation."}</p>
    {result?.archives?.length > 0 && <p className="hint">{result.archives.map(({ ticker, archive }) => `${ticker}: ${archive ? `#${archive.id} · ${archive.fetchedAt}` : "—"}`).join(" | ")}</p>}
    <form className="portfolioActions" onSubmit={addAccount}>
      <label>{t.accountName} <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <button className="button" type="submit">{t.addAccount}</button>
    </form>
    {ledger.accounts.length > 0 && <><h3>{t.accounts}</h3><ul>{ledger.accounts.map((account) => <li key={account.id}>{account.name} {!ledger.transactions.some((tx) => tx.account === account.id || tx.toAccount === account.id) && <button className="button" type="button" onClick={() => replaceLedger({ ...ledger, accounts: ledger.accounts.filter((item) => item.id !== account.id) })}>{t.remove}</button>}</li>)}</ul></>}
    <p>{t.help}</p>
    <form onSubmit={addTransaction} className="portfolioHolding">
      <label>{t.account}<select required value={form.account} onChange={(event) => setForm({ ...form, account: event.target.value })}><option value="">—</option>{ledger.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
      <label>{t.date}<input required type="date" max={today()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
      <label>{t.type}<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{["deposit", "withdrawal", "buy", "sell", "dividend", "fee", "tax", "transfer"].map((type) => <option key={type} value={type}>{t[type === "fee" || type === "tax" ? `${type}Type` : type]}</option>)}</select></label>
      {form.type === "transfer" && <label>{t.destination}<select required value={form.toAccount} onChange={(event) => setForm({ ...form, toAccount: event.target.value })}><option value="">—</option>{ledger.accounts.filter((account) => account.id !== form.account).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>}
      <label>{t.currency}<input required pattern="[A-Z]{3}" maxLength={3} value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} /></label>
      <label>{t.amount}<input required type="number" min="0.000001" step="any" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
      {trade && <><label>{t.ticker}<input required maxLength={20} value={form.ticker} onChange={(event) => setForm({ ...form, ticker: event.target.value.toUpperCase() })} /></label>
        <label>{t.quantity}<input required type="number" min="0.000001" step="any" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
        {["fee", "tax"].map((key) => <label key={key}>{t[key]}<input type="number" min="0" step="any" value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}</>}
      <button className="button" disabled={!ledger.accounts.length} type="submit">{t.addTransaction}</button>
    </form>
    <h3>{t.list}</h3>
    {!ledger.transactions.length ? <p>{t.none}</p> : <div className="portfolioTableWrap"><Table className="portfolioTable"><thead><tr><th>{t.date}</th><th>{t.account}</th><th>{t.type}</th><th>{t.amount}</th><th>{t.ticker}</th><th>{t.quantity}</th><th>{t.fee}</th><th>{t.tax}</th><th /></tr></thead><tbody>
      {ledger.transactions.map((tx) => <tr key={tx.id}><td>{tx.date}</td><td>{ledger.accounts.find((account) => account.id === tx.account)?.name}{tx.toAccount && ` → ${ledger.accounts.find((account) => account.id === tx.toAccount)?.name}`}</td><td>{t[tx.type === "fee" || tx.type === "tax" ? `${tx.type}Type` : tx.type]}</td><td>{tx.amount} {tx.currency}</td><td>{tx.ticker || "—"}</td><td>{tx.quantity || "—"}</td><td>{tx.fee || "—"}</td><td>{tx.tax || "—"}</td><td><button className="button" type="button" onClick={() => replaceLedger({ ...ledger, transactions: ledger.transactions.filter((item) => item.id !== tx.id) })}>{t.remove}</button></td></tr>)}
    </tbody></Table></div>}
    <p>{t.importHelp}</p><div className="portfolioActions"><button className="button" type="button" onClick={() => download("json")}>{t.exportJson}</button><button className="button" type="button" onClick={() => download("csv")}>{t.exportCsv}</button><label className="button portfolioImport">{t.import}<input type="file" accept=".csv,.json,text/csv,application/json" onChange={importFile} /></label></div>
    <p>{lang === "it" ? "La bozza locale del registro è facoltativa e leggibile da chi usa questo browser. Salvala di nuovo dopo ogni modifica. I dati ancora nel modulo non sono inclusi: aggiungi prima l'operazione o il conto." : "The optional local ledger draft is readable by others using this browser. Save it again after each change. Unsubmitted form data is not included: add the transaction or account first."}</p>
    <div className="portfolioActions"><button className="button" type="button" onClick={() => localDraft("save")}>{lang === "it" ? "Salva bozza registro" : "Save ledger draft"}</button><button className="button" type="button" onClick={() => localDraft("restore")}>{lang === "it" ? "Ripristina bozza registro" : "Restore ledger draft"}</button><button className="button" type="button" onClick={() => localDraft("delete")}>{lang === "it" ? "Elimina bozza registro" : "Delete ledger draft"}</button></div>
    <p>{t.pdf}</p><p>{t.consent}</p><p>{t.method}</p><p>{t.limitations}</p>
    <label><input type="checkbox" checked={compareBenchmark} disabled={loading} onChange={(event) => { setCompareBenchmark(event.target.checked); setBenchmark(null); setBenchmarkError(""); }} /> {lang === "it" ? "Confronta con SPY in EUR (ETF di riferimento, non indice; ricalcola dopo la modifica)" : "Compare with SPY in EUR (reference ETF, not an index; recalculate after changing)"}</label>
    <button className="button primary" type="button" disabled={loading || !ledger.transactions.length} onClick={calculate}>{loading ? t.loading : t.calculate}</button>
    {error && <p className="error" role="alert">{t.error}: {error}</p>}{message && <p role="status">{message}</p>}
    {result && <div className="portfolioResult">
      <p><strong>{t.value}: {money(result.latest.value)}</strong> · {t.performance}: <strong>{result.irr == null ? "—" : `${(Math.abs(result.irr) < 0.00005 ? 0 : result.irr * 100).toFixed(2)}%`}</strong></p>
      <p>{lang === "it" ? "Rendimento ponderato nel tempo cumulato" : "Cumulative time-weighted return"}: <strong>{result.twr == null ? "—" : `${(result.twr * 100).toFixed(2)}%`}</strong></p>
      {benchmark && <p>SPY ({benchmark.startDate} – {benchmark.endDate}): <strong>{(benchmark.value * 100).toFixed(2)}%</strong> · {lang === "it" ? "prezzi rettificati e cambi BCE; sedute precedenti se necessario, senza costi o imposte." : "adjusted closes and ECB rates; prior sessions where necessary, excluding costs and taxes."}</p>}
      {benchmarkError && <p className="error" role="alert">{lang === "it" ? "Confronto non disponibile" : "Comparison unavailable"}: {benchmarkError}</p>}
      {result.irr == null && <p>{t.noIrr}</p>}
      <h3>{t.chart}</h3><svg className="portfolioHistory" viewBox="0 0 600 180" role="img" aria-label={t.chart}>
        <polyline fill="none" stroke="#3478c8" strokeWidth="3" points={points.map((point, index) => `${points.length === 1 ? 300 : index / (points.length - 1) * 590 + 5},${175 - (point.value - min) / (max - min) * 170}`).join(" ")} />
      </svg>
      <details><summary>{t.chart}</summary><div className="portfolioTableWrap"><Table className="portfolioTable"><tbody>{points.map((point) => <tr key={point.date}><th scope="row">{point.date}</th><td>{money(point.value)}</td></tr>)}</tbody></Table></div></details>
      <h3>{t.rebalance}</h3><p>{t.targetHelp}</p><div className="portfolioTableWrap"><Table className="portfolioTable"><thead><tr><th>{t.holdings}</th><th>{t.value}</th><th>{t.actual}</th><th>{t.target}</th><th>{t.delta}</th></tr></thead><tbody>
        {targetRows.map(([key, value]) => <tr key={key}><th scope="row">{key}</th><td>{money(value)}</td><td>{result.latest.value ? (value / result.latest.value * 100).toFixed(1) : "—"}%</td><td><input aria-label={`${t.target} ${key}`} type="number" min="0" max="100" step="any" value={targets[key] ?? ""} onChange={(event) => setTargets({ ...targets, [key]: event.target.value })} /></td><td>{targetsValid ? (value / result.latest.value * 100 - Number(targets[key])).toFixed(1) : "—"}</td></tr>)}
      </tbody></Table></div>{!targetsValid && <p>{t.invalidTargets}</p>}
    </div>}
  </section>;
}
