"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { ALL_FAMOUS_ETF_TICKERS } from "../../lib/etfs.js";
import { MARKET_ASSETS } from "../../lib/market-overview.js";
import MarketOverview from "../market-overview.js";
import Navigation from "../navigation.js";
import LoadingIndicator from "../loading-indicator.js";

export default function MarketPage() {
  const [lang, setLang] = useState("it");
  const [watchlist, setWatchlist] = useState([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const controllerRef = useRef(null);

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem("ui-lang");
      if (savedLang === "it" || savedLang === "en") setLang(savedLang);
      const local = localStorage.getItem("etf_watchlist_v1");
      const cookie = document.cookie.split("; ").find((item) => item.startsWith("etf_watchlist="));
      const saved = local != null ? JSON.parse(local) : cookie ? JSON.parse(decodeURIComponent(cookie.slice("etf_watchlist=".length))) : [];
      if (!Array.isArray(saved) || saved.some((ticker) => typeof ticker !== "string")) throw new Error("Watchlist non valida");
      setWatchlist([...new Set(saved)]);
    } catch (e) {
      setStorageError(e.message || String(e));
    }
    setReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  async function load(refresh) {
    if (refresh) setHistoryRefresh((value) => value + 1);
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const catalog = new Set(ALL_FAMOUS_ETF_TICKERS);
    const selected = [...new Set([...MARKET_ASSETS.map((asset) => asset.ticker), ...watchlist])];
    const invalid = selected.filter((ticker) => !catalog.has(ticker));
    const tickers = selected.filter((ticker) => catalog.has(ticker));
    setRows(invalid.map((ticker) => ({ ticker, ok: false, error: "Ticker non presente nel catalogo" })));
    setProgress({ done: invalid.length, total: selected.length });
    setError("");
    setLoading(true);
    try {
      for (let offset = 0; offset < tickers.length; offset += 25) {
        const batch = tickers.slice(offset, offset + 25);
        const query = new URLSearchParams({ tickers: batch.join(",") });
        if (refresh) query.set("refresh", "1");
        const response = await fetch(`/api/etfs?${query}`, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        setRows((current) => [...current, ...data.data]);
        setProgress((current) => ({ ...current, done: current.done + data.data.length }));
      }
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message || String(e));
    } finally {
      if (controllerRef.current === controller) setLoading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    load(false);
    return () => controllerRef.current?.abort();
  }, [ready, watchlist]);

  return <main className="page">
    <Navigation lang={lang} active="market" />
    <header className="marketPageHeader"><div><h1 className="title">{lang === "it" ? "Mercati" : "Markets"}</h1><p className="subtitle">{lang === "it" ? "Confronta esempi di azioni, obbligazioni e altre attività." : "Compare examples of equities, bonds and other assets."}</p></div><Button type="button" variant="outline" className="button" onClick={() => load(true)} disabled={loading}>{lang === "it" ? "Aggiorna dati" : "Refresh data"}</Button></header>
    {loading && <LoadingIndicator>{lang === "it" ? "Caricamento dati" : "Loading data"} {progress.done}/{progress.total}</LoadingIndicator>}
    {storageError && <p className="error" role="alert">{lang === "it" ? "Impossibile leggere la watchlist" : "Could not read the watchlist"}: {storageError}</p>}
    {error && <p className="error" role="alert">{lang === "it" ? "Errore dati" : "Data error"}: {error}</p>}
    <MarketOverview rows={rows} watchlist={watchlist} loading={loading} error={error} lang={lang} historyRefresh={historyRefresh} />
  </main>;
}
