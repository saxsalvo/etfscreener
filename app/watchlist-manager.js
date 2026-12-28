"use client";

import { useEffect, useState } from "react";
import { ALL_FAMOUS_ETF_TICKERS } from "../lib/etfs.js";
import { validateWatchlistItems, watchlistFromCsv, watchlistToCsv } from "../lib/watchlist-transfer.js";
import { createLocalBackup, parseLocalBackup, restoreLocalBackup } from "../lib/local-backup.js";

const KEY = "etf_watchlist_notes";

export default function WatchlistManager({ watchlist, setWatchlist, lang }) {
  const it = lang === "it";
  const [notes, setNotes] = useState({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.values(parsed).some((value) => typeof value !== "string")) throw new Error("Invalid notes");
      setNotes(parsed);
    } catch {
      setMessage(it ? "Impossibile leggere le note salvate." : "Could not read saved notes.");
    }
  }, []);

  function persist(next) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setNotes(next);
      setMessage("");
      return true;
    } catch {
      setMessage(it ? "Impossibile salvare le note nel browser." : "Could not save notes in the browser.");
      return false;
    }
  }

  function download(format) {
    const items = watchlist.map((ticker) => ({ ticker, note: notes[ticker] || "" }));
    const data = format === "json" ? JSON.stringify({ version: 1, items }, null, 2) : watchlistToCsv(items);
    const url = URL.createObjectURL(new Blob([data], { type: format === "json" ? "application/json" : "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `watchlist.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error(it ? "File troppo grande (massimo 1 MB)." : "File too large (maximum 1 MB).");
      const text = await file.text();
      const isCsv = file.name.toLowerCase().endsWith(".csv");
      if (!isCsv && !file.name.toLowerCase().endsWith(".json")) throw new Error(it ? "Usa un file CSV o JSON." : "Use a CSV or JSON file.");
      const parsed = isCsv ? watchlistFromCsv(text) : JSON.parse(text);
      if (!isCsv && parsed?.version !== 1) throw new Error(it ? "Versione JSON non supportata." : "Unsupported JSON version.");
      const items = validateWatchlistItems(isCsv ? parsed : parsed.items, ALL_FAMOUS_ETF_TICKERS);
      const next = { ...notes, ...Object.fromEntries(items.map((item) => [item.ticker, item.note])) };
      if (!persist(next)) return;
      setWatchlist((current) => [...new Set([...current, ...items.map((item) => item.ticker)])]);
      setMessage(it ? `Importati ${items.length} ticker.` : `Imported ${items.length} tickers.`);
    } catch (error) {
      setMessage(`${it ? "Importazione non riuscita" : "Import failed"}: ${error.message}`);
    }
  }

  function downloadBackup() {
    try {
      const backup = createLocalBackup(localStorage);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "backup-etf-screener.json";
        link.click();
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setMessage("");
    } catch (error) {
      setMessage(`${it ? "Backup non riuscito" : "Backup failed"}: ${error.message}`);
    }
  }

  async function importBackup(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error(it ? "File troppo grande (massimo 5 MB)." : "File too large (maximum 5 MB).");
      const backup = parseLocalBackup(await file.text());
      if (!window.confirm(it ? "Sostituire watchlist, note, registrazioni, bozze, simulazioni e avvisi con il backup? I backup precedenti senza registro classifiche conservano quello attuale. La pagina verrà ricaricata." : "Replace watchlist, notes, registrations, drafts, simulations and alerts with the backup? Older backups without a ranking registry preserve the current one. The page will reload.")) return;
      restoreLocalBackup(localStorage, backup);
      window.location.reload();
    } catch (error) {
      setMessage(`${it ? "Ripristino non riuscito" : "Restore failed"}: ${error.message}`);
    }
  }

  return (
    <details className="dataStatus">
      <summary>{it ? "Gestisci watchlist e note" : "Manage watchlist and notes"}</summary>
      <p className="hint">{it ? "Note salvate solo in questo browser. L'importazione aggiunge ticker e sostituisce le note dei ticker importati." : "Notes are stored only in this browser. Import adds tickers and replaces notes for imported tickers."}</p>
      <div className="actions">
        <button className="button" onClick={() => download("json")}>Export JSON</button>
        <button className="button" onClick={() => download("csv")}>Export CSV</button>
        <label className="button watchlistImport">{it ? "Importa CSV / JSON" : "Import CSV / JSON"}<input type="file" accept=".csv,.json,text/csv,application/json" onChange={importFile} /></label>
      </div>
      <details>
        <summary>{it ? "Backup locale completo" : "Complete local backup"}</summary>
        <p className="hint">{it ? "Include watchlist, tutte le note, finestre e classifiche registrate, bozze salvate di posizioni e registro, simulazioni e impostazioni avvisi. Non include questionario, dati non salvati, preferenze grafiche o archivio prezzi. Il file resta sul dispositivo: custodiscilo perché contiene dati finanziari." : "Includes watchlist, all notes, registered windows and rankings, saved position and ledger drafts, simulations and alert settings. Excludes questionnaire, unsaved data, display preferences and price archive. The file stays on your device: protect it because it contains financial data."}</p>
        <button type="button" className="button" onClick={downloadBackup}>{it ? "Scarica backup JSON" : "Download JSON backup"}</button>{" "}
        <label className="button watchlistImport">{it ? "Ripristina backup JSON" : "Restore JSON backup"}<input type="file" accept=".json,application/json" onChange={importBackup} /></label>
      </details>
      {message && <p role="status">{message}</p>}
      {!watchlist.length && <p>{it ? "La watchlist è vuota." : "The watchlist is empty."}</p>}
      {watchlist.map((ticker) => <label key={ticker} className="watchlistNote"><strong>{ticker}</strong><textarea maxLength={10000} value={notes[ticker] || ""} placeholder={it ? "Nota personale" : "Personal note"} onChange={(event) => persist({ ...notes, [ticker]: event.target.value })} /></label>)}
    </details>
  );
}
