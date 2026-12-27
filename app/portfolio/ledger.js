"use client";

import { useRef, useState } from "react";
import { evaluateLedger, ledgerFromCsv, ledgerFromJson, ledgerToCsv, validateLedger } from "../../lib/portfolio-ledger.js";

const LABELS = {
  it: {
    title: "Registro e andamento", intro: "Un registro separato dalla composizione dichiarata sopra. Aggiungi conti e operazioni: i dati restano in memoria e si perdono ricaricando. Esporta un backup CSV o JSON per conservarli.",
    accountName: "Nome conto", addAccount: "Aggiungi conto", accounts: "Conti", remove: "Rimuovi", addTransaction: "Registra operazione", account: "Conto", destination: "Conto di destinazione",
    date: "Data", type: "Operazione", currency: "Valuta dell'operazione", amount: "Importo lordo", ticker: "Ticker Yahoo", quantity: "Quantità", fee: "Commissioni", tax: "Imposte",
    deposit: "Versamento esterno", withdrawal: "Prelievo esterno", buy: "Acquisto", sell: "Vendita", dividend: "Dividendo / provento", feeType: "Commissione", taxType: "Imposta", transfer: "Trasferimento interno",
    help: "Registra prima i versamenti; per acquisti e vendite indica importo totale lordo, quantità, commissioni e imposte nella valuta dell'operazione. I proventi vanno inseriti esplicitamente; imposte sui proventi come operazioni separate. I trasferimenti sono interni e nella stessa valuta. Per operazioni nello stesso giorno conta l'ordine di inserimento.",
    list: "Operazioni registrate", none: "Nessuna operazione registrata.", calculate: "Scarica quotazioni e calcola", loading: "Caricamento…",
    consent: "Su richiesta inviamo al server e a Yahoo i ticker del registro, non conti, quantità, valori o operazioni. Scarichiamo anche i cambi pubblici BCE. Solo ticker presenti nel catalogo; valute non disponibili o prezzi mancanti bloccano il calcolo.",
    method: "Valore mensile e XIRR annualizzato in EUR su tutti i conti: versamenti e prelievi esterni sono flussi; commissioni, imposte e proventi registrati incidono sulla liquidità. Non è rendimento ponderato per il tempo. Prezzi di chiusura non rettificati e cambi BCE di riferimento: non rappresentano necessariamente prezzi o cambi effettivi.",
    limitations: "Inserisci tutta la storia, comprese liquidità iniziali e distribuzioni. Eventi societari, conversioni valutarie e trasferimenti di titoli non sono gestiti; split rilevati bloccano il calcolo. Controlla i documenti del broker: non è un rendiconto fiscale.",
    noIrr: "XIRR non disponibile: servono flussi compatibili e date distinte; flussi con più cambi di segno possono avere più soluzioni.", value: "Valore complessivo", performance: "XIRR annualizzato", chart: "Valore mensile del portafoglio in euro", holdings: "Valori per strumento",
    rebalance: "Confronto con obiettivi liberi", targetHelp: "Indica gli obiettivi per ogni ticker e per tutta la liquidità; devono sommare a 100%. Le differenze sono descrittive, non ordini di acquisto o vendita.", target: "Obiettivo %", actual: "Peso attuale", delta: "Differenza (pp)", cash: "Liquidità", invalidTargets: "Inserisci obiettivi da 0 a 100 che sommano a 100%.",
    exportJson: "Esporta backup JSON", exportCsv: "Esporta registro CSV", import: "Importa registro CSV o JSON", importHelp: "L'importazione sostituisce conti e operazioni del registro, non le posizioni dichiarate sopra.", replace: "Sostituire tutti i conti e le operazioni del registro?", imported: "Registro importato.", error: "Errore", invalidFile: "File non valido o troppo grande (massimo 2 MB). Nessun dato sostituito.", pdf: "PDF Fineco e Trade Republic: supporto da sviluppare e verificare sugli esempi anonimizzati.",
  },
  en: {
    title: "Ledger and performance", intro: "A separate ledger from the declared positions above. Add accounts and transactions: data stays in memory and is lost on reload. Export a CSV or JSON backup to keep it.",
    accountName: "Account name", addAccount: "Add account", accounts: "Accounts", remove: "Remove", addTransaction: "Record transaction", account: "Account", destination: "Destination account",
    date: "Date", type: "Transaction", currency: "Transaction currency", amount: "Gross amount", ticker: "Yahoo ticker", quantity: "Quantity", fee: "Fees", tax: "Taxes",
    deposit: "External deposit", withdrawal: "External withdrawal", buy: "Purchase", sell: "Sale", dividend: "Dividend / income", feeType: "Fee", taxType: "Tax", transfer: "Internal transfer",
    help: "Record deposits first; for purchases and sales enter gross total, quantity, fees and taxes in the transaction currency. Enter distributions explicitly; record distribution taxes separately. Transfers are internal and in the same currency. For transactions on the same day insertion order applies.",
    list: "Recorded transactions", none: "No recorded transactions.", calculate: "Download prices and calculate", loading: "Loading…",
    consent: "On request, ledger tickers are sent to the server and Yahoo, but accounts, quantities, values and transactions are not. Public ECB rates are also downloaded. Catalog tickers only; missing currencies or prices prevent calculation.",
    method: "Monthly value and annualized XIRR in EUR across all accounts: external deposits and withdrawals are cash flows; recorded fees, taxes and distributions affect cash. This is not a time-weighted return. Unadjusted closing prices and ECB reference rates may differ from actual execution prices or rates.",
    limitations: "Enter the complete history, including initial cash and distributions. Corporate actions, currency conversions and security transfers are not supported; detected splits prevent calculation. Check broker documents: this is not a tax report.",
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

export default function PortfolioLedger({ lang }) {
  const t = LABELS[lang];
  const [ledger, setLedger] = useState(emptyLedger);
  const [name, setName] = useState("");
  const [form, setForm] = useState(emptyTransaction);
  const [result, setResult] = useState(null);
  const [targets, setTargets] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const revision = useRef(0);

  function replaceLedger(next) {
    revision.current += 1;
    setLedger(next);
    setResult(null);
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
      const rates = data.transactions.some((item) => item.currency !== "EUR") ? (await get("/api/portfolio-rates", "BCE")).rates : [];
      const analysis = evaluateLedger(data, Object.fromEntries(histories), rates, today());
      if (revision.current !== currentRevision) throw new Error(lang === "it" ? "Il registro è cambiato durante il calcolo; riprova." : "The ledger changed during calculation; try again.");
      setResult(analysis);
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
    {!ledger.transactions.length ? <p>{t.none}</p> : <div className="portfolioTableWrap"><table className="portfolioTable"><thead><tr><th>{t.date}</th><th>{t.account}</th><th>{t.type}</th><th>{t.amount}</th><th>{t.ticker}</th><th>{t.quantity}</th><th>{t.fee}</th><th>{t.tax}</th><th /></tr></thead><tbody>
      {ledger.transactions.map((tx) => <tr key={tx.id}><td>{tx.date}</td><td>{ledger.accounts.find((account) => account.id === tx.account)?.name}{tx.toAccount && ` → ${ledger.accounts.find((account) => account.id === tx.toAccount)?.name}`}</td><td>{t[tx.type === "fee" || tx.type === "tax" ? `${tx.type}Type` : tx.type]}</td><td>{tx.amount} {tx.currency}</td><td>{tx.ticker || "—"}</td><td>{tx.quantity || "—"}</td><td>{tx.fee || "—"}</td><td>{tx.tax || "—"}</td><td><button className="button" type="button" onClick={() => replaceLedger({ ...ledger, transactions: ledger.transactions.filter((item) => item.id !== tx.id) })}>{t.remove}</button></td></tr>)}
    </tbody></table></div>}
    <p>{t.importHelp}</p><div className="portfolioActions"><button className="button" type="button" onClick={() => download("json")}>{t.exportJson}</button><button className="button" type="button" onClick={() => download("csv")}>{t.exportCsv}</button><label className="button portfolioImport">{t.import}<input type="file" accept=".csv,.json,text/csv,application/json" onChange={importFile} /></label></div>
    <p>{t.pdf}</p><p>{t.consent}</p><p>{t.method}</p><p>{t.limitations}</p>
    <button className="button primary" type="button" disabled={loading || !ledger.transactions.length} onClick={calculate}>{loading ? t.loading : t.calculate}</button>
    {error && <p className="error" role="alert">{t.error}: {error}</p>}{message && <p role="status">{message}</p>}
    {result && <div className="portfolioResult">
      <p><strong>{t.value}: {money(result.latest.value)}</strong> · {t.performance}: <strong>{result.irr == null ? "—" : `${(Math.abs(result.irr) < 0.00005 ? 0 : result.irr * 100).toFixed(2)}%`}</strong></p>
      {result.irr == null && <p>{t.noIrr}</p>}
      <h3>{t.chart}</h3><svg className="portfolioHistory" viewBox="0 0 600 180" role="img" aria-label={t.chart}>
        <polyline fill="none" stroke="#3478c8" strokeWidth="3" points={points.map((point, index) => `${points.length === 1 ? 300 : index / (points.length - 1) * 590 + 5},${175 - (point.value - min) / (max - min) * 170}`).join(" ")} />
      </svg>
      <details><summary>{t.chart}</summary><div className="portfolioTableWrap"><table className="portfolioTable"><tbody>{points.map((point) => <tr key={point.date}><th scope="row">{point.date}</th><td>{money(point.value)}</td></tr>)}</tbody></table></div></details>
      <h3>{t.rebalance}</h3><p>{t.targetHelp}</p><div className="portfolioTableWrap"><table className="portfolioTable"><thead><tr><th>{t.holdings}</th><th>{t.value}</th><th>{t.actual}</th><th>{t.target}</th><th>{t.delta}</th></tr></thead><tbody>
        {targetRows.map(([key, value]) => <tr key={key}><th scope="row">{key}</th><td>{money(value)}</td><td>{result.latest.value ? (value / result.latest.value * 100).toFixed(1) : "—"}%</td><td><input aria-label={`${t.target} ${key}`} type="number" min="0" max="100" step="any" value={targets[key] ?? ""} onChange={(event) => setTargets({ ...targets, [key]: event.target.value })} /></td><td>{targetsValid ? (value / result.latest.value * 100 - Number(targets[key])).toFixed(1) : "—"}</td></tr>)}
      </tbody></table></div>{!targetsValid && <p>{t.invalidTargets}</p>}
    </div>}
  </section>;
}
