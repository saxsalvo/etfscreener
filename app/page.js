"use client";

import Link from "next/link";
import { cloneElement, Fragment, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";

import { Button } from "../components/ui/button.js";
import { Card } from "../components/ui/card.js";
import { Table } from "../components/ui/table.js";
import { mergeVisibleColumns } from "../lib/visible-columns.js";
import { CUSTOM_METRICS, normalizeProfile, PROFILE_METRICS } from "../lib/investment-status.js";
import { screeningInsights, isKnownLeveraged } from "../lib/screening-insights.js";
import { categoryLabel } from "../lib/category-labels.js";
import { fundFacts, groupListings, screenerGroup, trendStrength } from "../lib/screener-presentation.js";
import { CATEGORICAL_COLUMN_KEYS, NUMERIC_COLUMN_KEYS, columnFilterOptions, columnPassesFilter, getColumnNumericValue } from "../lib/screener-filters.js";
import { useScreenerTable } from "../lib/screener-table.js";
import { ALL_FAMOUS_ETF_TICKERS } from "../lib/etfs.js";
import { clearCachedQuotes, readCachedQuotes, saveCachedQuotes } from "../lib/quote-cache.js";
import Navigation from "./navigation.js";
import LoadingIndicator from "./loading-indicator.js";
import PortfolioTools from "./portfolio-tools.js";
import WatchlistManager from "./watchlist-manager.js";
import useModalFocus from "./use-modal-focus.js";

const PAGE_SIZE = 25;
const CAPITAL_FLOW_LIMIT = 10;
const FLOW_PERIODS = [
  { key: "dailyReturn", label: "1G" },
  { key: "threeDayReturn", label: "3G" },
  { key: "weekReturn", label: "1S" },
  { key: "monthReturn", label: "1M" },
];
const COOKIE_VISIBLE_COLUMNS = "visible_etf_columns";
const COOKIE_SORT = "etf_sort";
const COOKIE_CONSENT_KEY = "cookie_consent_choice";
const COOKIE_WATCHLIST = "etf_watchlist";
const WATCHLIST_STORAGE_KEY = "etf_watchlist_v1";
const COOKIE_INVESTMENT_PROFILE = "etf_investment_profile";
const COOKIE_TOUR_COMPLETED = "etf_tour_completed";
const COOKIE_COLUMN_FILTERS = "etf_column_filters_v2";
const LEGACY_COLUMN_FILTERS = "etf_column_filters";
const SIMULATIONS_STORAGE_KEY = "etf_simulations";

const ALL_COLUMN_KEYS = [
  "ticker",
  "name",
  "category",
  "insights",
  "ter",
  "currency",
  "score",
  "price",
  "dailyReturn",
  "threeDayReturn",
  "weekReturn",
  "monthReturn",
  "year1Return",
  "year3Return",
  "year5Return",
  "year10Return",
  "trend",
  "rsi14",
  "positive10",
  "positive20",
  "streak",
  "distanceSma20",
  "distanceSma200",
  "smaCross",
  "rvol",
  "volatility20d",
  "drawdownFromAth",
  "range52wPosition",
  "distance52wHigh",
  "maxDrawdown52w",
  "netAssets",
  "borsa",
];

const DEFAULT_VISIBLE_COLUMNS = [
  "name",
  "category",
  "trend",
  "year1Return",
  "volatility20d",
  "ter",
];

const COLUMN_WIDTHS = {
  ticker: "108px",
  name: "250px",
  category: "160px",
  insights: "300px",
  ter: "90px",
  currency: "90px",
  trend: "82px",
  status: "128px",
  score: "66px",
  price: "108px",
  dailyReturn: "88px",
  threeDayReturn: "88px",
  weekReturn: "88px",
  monthReturn: "88px",
  year1Return: "92px",
  year3Return: "92px",
  year5Return: "92px",
  year10Return: "92px",
  rsi14: "84px",
  positive10: "96px",
  positive20: "96px",
  streak: "96px",
  distanceSma20: "102px",
  distanceSma200: "108px",
  smaCross: "128px",
  rvol: "86px",
  volatility20d: "90px",
  drawdownFromAth: "112px",
  range52wPosition: "118px",
  distance52wHigh: "96px",
  maxDrawdown52w: "112px",
  netAssets: "96px",
  seasonality: "150px",
  borsa: "120px",
};

const I18N = {
  it: {
    pageTitle: "ETF Performance Screener",
    pageSubtitle: "Momentum, trend, volume e rischio per confrontare gli ETF",
    langItalian: "Italiano",
    langEnglish: "Inglese",
    guideButton: "Guida",
    chartLinkTitle: "Apri grafico TradingView",
    cookieTitle: "Preferenze cookie",
    cookieBody: "Usiamo cookie tecnici solo per salvare colonne visibili e ordinamento. Questo avviso viene mostrato solo la prima volta.",
    cookieAccept: "Accetta cookie tecnici",
    cookieReject: "Continua senza cookie",
    selectColumnsButton: "Seleziona colonne",
    columnsTitle: "Colonne visibili",
    columnsHint: "Seleziona le colonne da mostrare in tabella. Le preferenze vengono salvate automaticamente.",
    presetEssential: "Preset essenziale",
    presetAll: "Mostra tutte",
    closeColumns: "Chiudi selettore",
    showFilters: "Mostra filtri",
    hideFilters: "Nascondi filtri",
    githubTitle: "Apri repository GitHub",
    searchLabel: "Cerca",
    searchPlaceholder: "Ticker, nome o categoria...",
    showOnlyLabel: "Mostra solo tipologia",
    allCategories: "Tutte le categorie",
    excludeLabel: "Escludi categorie",
    excludePlaceholder: "Categorie da escludere",
    clearExcluded: "Pulisci",
    selectedCount: (n) => `${n} selezionate`,
    aumMinLabel: "AUM minimo (milioni)",
    aumPlaceholder: "Es. 500",
    terMaxLabel: "TER massimo (%)",
    terPlaceholder: "Es. 0.50",
    missingLabel: "Dati AUM/TER mancanti",
    include: "Includi",
    exclude: "Escludi",
    minSuccessLabel: "Success rate stagionale min. (%)",
    resetFilters: "Azzera filtri",
    filterButtonLabel: "Filtra colonna",
    filterMin: "Min",
    filterMax: "Max",
    filterClear: "Rimuovi filtro",
    filterSearchPlaceholder: "Cerca valore...",
    filterNoOptions: "Nessun valore",
    filterShowMore: "Mostra altri",
    refreshQuotes: "Aggiorna quotazioni",
    capitalFlows: "Forza relativa",
    simulations: "Simulazioni",
    buy: "Buy",
    buyTitle: "Aggiungi simulazione",
    buyQuantity: "Quantita",
    buyPrice: "Prezzo di acquisto",
    buyConfirm: "Registra acquisto",
    simulationsTitle: "Simulazioni acquisto",
    simulationsHint: "Le metriche di acquisto sono congelate; il rendimento usa l'ultima quotazione disponibile.",
    simulationDate: "Data acquisto",
    currentPrice: "Prezzo attuale",
    investment: "Investito",
    currentValue: "Valore attuale",
    returnSinceBuy: "Rendimento",
    frozenMetrics: "Metriche all'acquisto",
    removeSimulation: "Rimuovi simulazione",
    futureSeasonality: "Stagionalità future",
    analyzeFiltered: "Analizza stagionalità ETF filtrati",
    hint: "Questo screener combina momentum, trend, volume e rischio. La stagionalità è nella pagina dedicata.",
    scrollHint: "Suggerimento: scorri orizzontalmente per vedere tutte le colonne.",
    statusLoading: "caricamento in corso...",
    statusSeasonality: (done, total) => `stagionalità ${done}/${total}`,
    statusLoaded: (loaded, total, shown) => `Caricati ${loaded}/${total || "..."} ETF · risultati ${shown}`,
    statusError: "Errore",
    noResults: "Nessun ETF con i filtri correnti.",
    modalClose: "Chiudi",
    flowTitle: "Forza relativa",
    flowHint: "Classifiche basate sui rendimenti: non misurano entrate o uscite di capitale.",
    flowIn: "Rendimenti maggiori",
    flowOut: "Rendimenti minori",
    noData: "Nessun dato disponibile.",
    aligned: "Allineata",
    watch: "Attenzione",
    detail: "Dettaglio",
    legalTitle: "Avvertenza legale",
    legalBody:
      "Il sottoscritto non potra essere ritenuto responsabile di alcun danno indiretto, consequenziale o incidentale, inclusi, a titolo meramente esemplificativo, perdite di profitto o guadagno, interruzioni di attivita commerciale, perdita di dati o qualunque pregiudizio derivante dall'utilizzo, dall'impossibilita di utilizzare o dall'aver ritenuto attendibili i materiali contenuti in questo sito.",
    legalBody2:
      "I contenuti hanno finalita esclusivamente informative e didattiche e non costituiscono consulenza finanziaria o sollecitazione all'investimento.",
    dataSourceNote: "Dati di mercato forniti da Yahoo Finance.",
    guide: {
      title: "Guida applicazione",
      intro:
        "Questa applicazione e uno screener ETF dinamico: raccoglie dati di mercato, li normalizza e li trasforma in metriche utili per confrontare forza, rischio e stagionalità.",
      sections: [
        {
          title: "Come funziona in sintesi",
          items: [
            "Il backend scarica quotazioni e storico dai provider, poi calcola indicatori come RSI, trend, drawdown e rendimenti multi-orizzonte.",
            "La tabella principale mostra ogni ETF come una riga comparabile, ordinabile e filtrabile.",
            "I pulsanti aprono gli approfondimenti; la stagionalità è nella pagina dedicata.",
          ],
        },
        {
          title: "Filtri: campo per campo",
          items: [
            "Cerca: filtra per ticker, nome o categoria.",
            "Mostra solo tipologia: limita la vista a una singola categoria.",
            "Escludi categorie: multiselect a checkbox per rimuovere piu categorie in un colpo solo.",
            "AUM minimo (milioni): esclude ETF troppo piccoli in termini di masse gestite.",
            "TER massimo (%): elimina ETF con costi superiori alla soglia.",
            "Dati AUM/TER mancanti: scegli se includere o escludere righe con dati incompleti.",
          ],
        },
        {
          title: "Azioni principali",
          items: [
            "Azzera filtri: resetta tutti i criteri di ricerca.",
            "Aggiorna quotazioni: forza un refresh dati lato server.",
            "Forza relativa: confronta i rendimenti degli ETF nel periodo selezionato, senza misurare flussi di capitale.",
            "Stagionalità future: apre la ricerca stagionale per watchlist, ticker selezionati o catalogo.",
          ],
        },
        {
          title: "Lettura tabella e colonne",
          items: [
            "Le intestazioni sono ordinabili; clicca il titolo colonna per invertire ascendente/discendente.",
            "Trend, RSI, Positivi, Streak, RVOL e Volatilita aiutano a capire momentum e rischio nel breve.",
            "52W High, Drawdown massimo 52W, Drawdown da ATH e Posizione 52W misurano distanza dai massimi, severita delle fasi di ribasso e posizione nel canale annuale.",
            "Dist SMA200 e Cross SMA50/200 completano la lettura strutturale di lungo periodo; l'asterisco sul cross segnala un cambio nelle ultime 5 sedute.",
            "Score sintetizza piu segnali in un unico valore 0-100.",
            "Status traduce le metriche del profilo Long term, Short term o Custom in Strong Buy/Buy/Hold/Sell; scegli il profilo da Impostazioni e clicca il badge per l'analisi completa.",
            "Clicca il ticker per aprire la pagina stagionale con quel fondo selezionato.",
          ],
        },
        {
          title: "Metriche principali: spiegazione pratica dettagliata",
          items: [
            "Ticker: identificativo breve del fondo. Esempio pratico: VOO, IVV e SPY replicano S&P 500 ma hanno emittenti, liquidita e TER diversi; il ticker evita errori di esecuzione quando imposti ordini rapidi.",
            "Nome ETF: descrive provider, indice e struttura. Esempio pratico: due prodotti con 'Nasdaq 100' nel nome possono differire per domicilio, replica fisica/sintetica e valuta di quotazione; il nome completo chiarisce cosa stai realmente comprando.",
            "Categoria: cluster per strategia/asset class. Esempio pratico: se vuoi ridurre rischio, escludi leveragedInverse e concentri la scansione su broadMarketUS e bonds, abbassando la varianza media del paniere.",
            "Trend: regola reale basata su 3 medie mobili. Forte se Prezzo > SMA20 > SMA50 > SMA200; Debole se il prezzo e sotto sia SMA20 sia SMA50 e SMA20 e sotto SMA50; altrimenti Neutro. Esempio: Prezzo 104, SMA20 100, SMA50 98, SMA200 90 => Forte. Con SMA200 a 105 la stessa situazione diventerebbe Neutro: per questo ETF volatili o in recupero (es. materie prime/minerari) restano spesso 'Neutro' anche con momentum recente positivo.",
            "RSI 14: formula RSI = 100 - (100 / (1 + RS)), con RS = media guadagni 14g / media perdite 14g. Esempio numerico: gain medio 1.4, loss medio 0.7 => RS=2 => RSI=66.67; valore alto segnala spinta, ma anche probabilita di consolidamento.",
            "Positivi 10G: formula Pos10 = somma indicatori [Close_t > Close_{t-1}] su 10 giorni. Esempio: 8/10 significa che l'80% delle ultime sedute e stato positivo, quindi il movimento ha continuita nel brevissimo.",
            "Positivi 20G: stessa formula su 20 giorni. Esempio: 14/20 (70%) conferma un bias rialzista piu robusto rispetto a un picco isolato su 10 giorni.",
            "Streak 20G: consecutivita delle chiusure positive recenti. Esempio: sequenza + + + - + + produce streak corrente 2 e massimo recente 3; una streak in espansione puo indicare accelerazione in corso.",
            "Dist SMA20: formula Dist% = ((Prezzo / SMA20) - 1) * 100. Esempio: Prezzo 105 e SMA20 100 => +5%; a +12/+15% il prezzo puo essere esteso e statisticamente piu esposto a pullback verso media.",
            "RVOL: formula RVOL = Volume oggi / media Volume 20g. Esempio: 3.0M contro media 1.5M => 2.0x; un breakout con RVOL > 1.8x e in genere piu credibile di uno con RVOL 0.7x.",
            "Vol 20D: formula Vol ann. = stdev(rendimenti giornalieri 20g) * sqrt(252) * 100. Esempio: stdev 0.9% => vol ~14.3%; stdev 2.2% => vol ~34.9%. Serve per confrontare rendimento atteso e rischio.",
            "52W High: formula Dist52W% = ((Prezzo / Max_52w) - 1) * 100. Esempio: da massimo 100 a prezzo 97 => -3%; da 100 a 72 => -28%. Distanze piccole spesso indicano leadership relativa.",
            "Max DD 52W: formula DD_t = ((Prezzo_t / picco_precedente_t) - 1) * 100, Max DD = minimo DD_t a 52 settimane. Esempio: picco 120, minimo successivo 90 => -25%. Misura la severita storica delle fasi di stress.",
            "AUM: capitale complessivo gestito (quote * NAV). Esempio: ETF da 20B tende ad avere book piu profondo e spread piu stretti rispetto a ETF da 70M, con impatto pratico su slippage e costi impliciti.",
            "Score: punteggio additivo 0-100 (poi troncato a 100): +12 Prezzo>SMA20, +10 SMA20>SMA50, +10 SMA50>SMA200, fino a +20 da RSI14, fino a +18 da Positivi20, fino a +10 da RVOL, fino a +10 da Volatilita20D (piu bassa e meglio), fino a +10 da Distanza SMA20 (penalizzata sia sopra sia sotto), fino a +5 di qualita (AUM/TER/eta). La stagionalità NON e inclusa nello Score. Esempio: SMA allineate (+32), RSI 55 (+15.4), Positivi20 14/20 (+12.6), RVOL 1.2 (+4.8), Vol20D 22% (+2.1), Dist.SMA20 6% (+6), Qualita 3 => totale ~76.",
            "Status: giudizio Strong Buy/Buy/Hold/Sell calcolato sommando un voto pesato per ciascuna metrica (trend, RSI14, Positivi20, Dist SMA20, RVOL, Vol20D, 52W High, Max DD 52W, rendimento 1M, qualita del fondo); il totale determina l'etichetta e ogni voto diventa una motivazione leggibile nel dialog di dettaglio.",
            "1D: formula R_1D% = ((Close_t / Close_{t-1}) - 1) * 100. Esempio: 102 vs 100 => +2.00%. Utile per catturare shock giornalieri, ma da leggere con RVOL per evitare falsi segnali.",
            "3D: formula R_3D% = ((Close_t / Close_{t-3}) - 1) * 100. Esempio: 103.5 vs 100 => +3.50%. Riduce il rumore di una singola candela.",
            "1W: formula R_1W% = ((Close_t / Close_{t-5}) - 1) * 100. Esempio: 106 vs 100 => +6.00%. Se accompagnato da vol stabile, il segnale e generalmente piu sano.",
            "1M: rendimento rispetto a circa un mese di calendario prima. Esempio: 109 vs 100 => +9.00%. Questa metrica puo alimentare la classifica di forza relativa.",
            "1Y: formula R_1Y% = ((Close_t / Close_{t-252}) - 1) * 100 circa. Esempio: 128 vs 100 => +28%. Mostra la qualita del trend annuale oltre il rumore tattico.",
            "3Y: formula R_3Y% = ((Close_t / Close_{t-756}) - 1) * 100 circa. Esempio: 160 vs 100 => +60% cumulato. Aiuta a distinguere forza strutturale da fasi brevi favorevoli.",
            "5Y: formula R_5Y% = ((Close_t / Close_{t-1260}) - 1) * 100 circa. Esempio: 210 vs 100 => +110% cumulato. Utile per confrontare resilienza in cicli di mercato completi.",
            "10Y: formula R_10Y% = ((Close_t / Close_{t-2520}) - 1) * 100 circa. Esempio: 330 vs 100 => +230% cumulato. Misura la capacita del tema/indice di creare valore nel lungo periodo.",
            "Successo stagionale: percentuale di finestre storiche con rendimento positivo; il numero di osservazioni e la copertura sono essenziali per interpretarlo.",
            "Borsa (Exchange): sede di quotazione. Esempio pratico: conoscere NYSE, NASDAQ o Borsa Italiana aiuta a gestire orari di apertura, spread in pre-market e conversione valutaria.",
          ],
        },
        {
          title: "Dettaglio stagionalità",
          items: [
            "Apri la pagina stagionale, avvia un'analisi e mostra le statistiche del risultato.",
            "Confronta rendimento e success rate su 10/15/20/30 anni, quando lo storico è sufficiente.",
            "Tutti i giorni: tabella completa giornaliera con media, mediana, migliore/peggiore seduta e campioni, separati anche in Bull/Bear.",
            "Mesi: vista aggregata mensile con campioni Bull/Bear, basati su SPY sopra/sotto SMA200 alla data dell'osservazione.",
          ],
        },
        {
          title: "Forza relativa",
          items: [
            "Il pannello mostra una proxy di rotazione, non flussi netti certificati: Yahoo Finance non fornisce trasferimenti reali tra ETF.",
            "Le classifiche confrontano i rendimenti nel periodo selezionato e riportano anche RVOL e score; non indicano trasferimenti osservati.",
            "La forza media delle categorie e una media dei rendimenti degli ETF disponibili, non una misura dei flussi di capitale.",
          ],
        },
        {
          title: "Pagina secondaria: stagionalità future",
          items: [
            "Cerca finestre future nell'intervallo oppure analizza un periodo esatto, mostrando la copertura storica.",
            "Il regime bull/bear usa SPY e SMA200 alla prima seduta della finestra storica.",
            "La ricerca ottimizza sugli stessi dati storici e può sovrastimare i risultati; non è una previsione.",
          ],
        },
      ],
      metricsButton: "Dettaglio metriche",
      metricsIntro: "Seleziona una metrica per vedere formula, perche si usa ed un esempio pratico dettagliato.",
      backToGuide: "Torna alla guida",
      backToMetrics: "Torna all'elenco metriche",
      metricFormulaLabel: "Formula:",
      metricPurposeLabel: "Perche si usa:",
      metricExampleLabel: "Esempio pratico:",
      close: "Chiudi",
    },
    trendStrong: "Forte",
    trendNeutral: "Neutro",
    trendWeak: "Debole",
    statusLabels: {
      strong_buy: "Strong Buy",
      buy: "Buy",
      hold: "Hold",
      sell: "Sell",
    },
    statusModalHint: "Analisi metrica per metrica alla base del giudizio.",
    statusPointsLabel: "Punteggio segnali",
    columns: {
      ticker: "Ticker",
      name: "Nome ETF",
      category: "Categoria",
      insights: "Contesto",
      ter: "TER %",
      currency: "Valuta",
      trend: "Trend",
      status: "Status",
      rsi14: "RSI 14",
      positive10: "Positivi 10G",
      positive20: "Positivi 20G",
      streak: "Streak 20G",
      distanceSma20: "Dist SMA20",
      distanceSma200: "Dist SMA200",
      smaCross: "Cross SMA50/200",
      rvol: "RVOL",
      volatility20d: "Vol 20D",
      drawdownFromAth: "DD da ATH",
      range52wPosition: "Posizione 52W",
      distance52wHigh: "52W High",
      maxDrawdown52w: "Max DD 52W",
      netAssets: "AUM",
      score: "Score",
      price: "Prezzo",
      dailyReturn: "1D",
      threeDayReturn: "3D",
      weekReturn: "1W",
      monthReturn: "1M",
      year1Return: "1Y",
      year3Return: "3Y",
      year5Return: "5Y",
      year10Return: "10Y",
      seasonality: "Seasonality",
      borsa: "Borsa",
    },
    columnHelp: {
      ticker: "Simbolo dell'ETF per identificarlo rapidamente.",
      name: "Nome completo del fondo quotato.",
      category: "Categoria del fondo per area o strategia.",
      trend: "Stato del trend rispetto alle medie mobili.",
      status: "Giudizio Strong Buy/Buy/Hold/Sell basato su tutte le metriche; clicca per il dettaglio.",
      rsi14: "Forza relativa su 14 periodi.",
      positive10: "Giorni positivi nelle ultime 10 sedute.",
      positive20: "Giorni positivi nelle ultime 20 sedute.",
      streak: "Consecutivita dei giorni positivi recenti.",
      distanceSma20: "Distanza percentuale dal prezzo medio a 20 giorni.",
      distanceSma200: "Distanza percentuale del prezzo dalla SMA a 200 sedute.",
      smaCross: "Regime e ultimo incrocio tra SMA50 e SMA200; * indica un segnale nelle ultime 5 sedute.",
      rvol: "Volume relativo contro media 20 giorni.",
      volatility20d: "Volatilita annualizzata su base 20 giorni.",
      drawdownFromAth: "Drawdown corrente rispetto al massimo storico disponibile.",
      range52wPosition: "Posizione del prezzo tra minimo e massimo delle ultime 52 settimane.",
      distance52wHigh: "Distanza dal massimo annuale.",
      maxDrawdown52w: "Massima discesa registrata nell'ultimo anno.",
      netAssets: "Asset under management del fondo.",
      score: "Punteggio sintetico 0-100.",
      price: "Ultimo prezzo di chiusura disponibile sul mercato di quotazione.",
      dailyReturn: "Performance ultimo giorno.",
      threeDayReturn: "Performance ultime 3 sedute.",
      weekReturn: "Performance ultima settimana.",
      monthReturn: "Performance ultimo mese.",
      year1Return: "Rendimento di prezzo negli ultimi 12 mesi.",
      year3Return: "Rendimento di prezzo cumulato negli ultimi 3 anni.",
      year5Return: "Rendimento di prezzo cumulato negli ultimi 5 anni.",
      year10Return: "Rendimento di prezzo cumulato negli ultimi 10 anni.",
      seasonality: "Allineamento con stagionalità favorevole.",
      borsa: "Mercato di quotazione del fondo.",
    },
    tooltip: {
      trend: "Trend",
      rsi14: "RSI 14",
      positive: "Positivi 10/20 giorni",
      streak: "Streak 20G",
      distSma20: "Distanza da SMA20",
      rvol: "Volume relativo",
      vol20d: "Volatilita 20D",
      high52: "Distanza 52W High",
      maxDd: "Max Drawdown 52W",
      aum: "AUM",
      score: "ETF Score 0-100",
      d1: "1 giorno",
      d3: "3 giorni",
      w1: "1 settimana",
      m1: "1 mese",
      seasonality: "Allineamento stagionale",
    },
    tooltipBody: {
      trend:
        "Regola reale: Forte se Prezzo > SMA20 > SMA50 > SMA200 (allineamento rialzista su 3 medie); Debole se Prezzo <= SMA20 e Prezzo <= SMA50 e SMA20 <= SMA50; in tutti gli altri casi Neutro. Esempio: Prezzo 104, SMA20 100, SMA50 98, SMA200 90 => Forte. Se SMA200 fosse 105 la classificazione scenderebbe a Neutro anche con prezzo forte.",
      rsi14:
        "Formula: RSI = 100 - (100 / (1 + RS)), con RS = media guadagni 14g / media perdite 14g. Esempio: media gain 1.2, media loss 0.6 => RS=2 => RSI=66.67.",
      positive:
        "Formula: Positivi N = conteggio[(Close_t - Close_{t-1}) > 0] su N sedute. Esempio: 8 giorni positivi su 10 e 14 su 20 indicano persistenza del rialzo.",
      streak:
        "Formula: streak = massimo k consecutivo recente con (Close_i - Close_{i-1}) > 0. Esempio: ultimi segni + + + - + => streak corrente 1, massimo recente 3.",
      distSma20:
        "Formula: Dist SMA20 % = ((Prezzo / SMA20) - 1) * 100. Esempio: Prezzo 105, SMA20 100 => +5%; Prezzo 94 => -6%.",
      rvol:
        "Formula: RVOL = Volume oggi / media Volume 20g. Esempio: 2.4M / 1.2M = 2.0x (partecipazione elevata); 0.7x indica volume sotto media.",
      vol20d:
        "Formula: Vol 20D ann. = stdev(rendimenti giornalieri 20g) * sqrt(252) * 100. Esempio: stdev 1.1% => 0.011*sqrt(252)=17.46% ann.",
      high52:
        "Formula: Dist 52W High % = ((Prezzo / Max_52w) - 1) * 100. Esempio: Prezzo 98, Max 100 => -2%; Prezzo 75 => -25%.",
      maxDd:
        "Formula: DD_t = ((Prezzo_t / picco_precedente_t) - 1) * 100; Max DD = minimo DD_t su 52 settimane. Esempio: da 120 a 90 => -25%.",
      aum:
        "AUM e il capitale totale gestito dal fondo (somma quote * NAV). Esempio: 25B tende ad avere spread piu stretti rispetto a 80M.",
      score:
        "Formula reale (somma di punteggi parziali, poi troncata a 100): +12 se Prezzo>SMA20; +10 se SMA20>SMA50; +10 se SMA50>SMA200; fino a +20 da RSI14; fino a +18 da Positivi20; fino a +10 da RVOL; fino a +10 da Volatilita20D (piu bassa e meglio); fino a +10 da Distanza SMA20 (penalizzata sia sopra sia sotto la media); fino a +5 di qualita (AUM/TER/eta fondo). La stagionalità NON e inclusa nello Score. Esempio: componenti SMA allineate (+32), RSI 55 (+15.4), Positivi20 14/20 (+12.6), RVOL 1.2 (+4.8), Vol20D 22% (+2.1), Dist.SMA20 6% (+6), Qualita 3 => totale ~76.",
      d1: "Formula: 1D % = ((Close_t / Close_{t-1}) - 1) * 100. Esempio: 102 vs 100 => +2.00%.",
      d3: "Formula: 3D % = ((Close_t / Close_{t-3}) - 1) * 100. Esempio: 103.5 vs 100 => +3.50%.",
      w1: "Formula: 1W % = ((Close_t / Close_{t-5}) - 1) * 100. Esempio: 106 vs 100 => +6.00%.",
      m1: "Formula: 1M % = ((Close_t / Close_{t-21}) - 1) * 100 circa. Esempio: 109 vs 100 => +9.00%.",
      seasonality:
        "Criterio: allineata se la data attuale cade in una finestra con media > 0 e success rate >= soglia (es. 60%) su 10/15/20 anni. Esempio: 11/15 anni positivi => 73.3%.",
    },
    metricDetails: {
      ticker: {
        formula: "Nessuna formula: e il simbolo identificativo assegnato dal mercato di quotazione.",
        purpose: "Serve per identificare senza ambiguita lo strumento da comprare o monitorare, evitando di confondere ETF con nomi o strategie simili.",
        example: "VOO, IVV e SPY replicano tutti l'S&P 500 ma sono emessi da societa diverse (Vanguard, iShares, State Street): il ticker e l'unico modo sicuro per sapere quale stai selezionando.",
      },
      name: {
        formula: "Nessuna formula: e il nome completo del fondo restituito dal provider dati.",
        purpose: "Aiuta a capire provider, indice replicato e struttura del fondo senza dover cercare altrove.",
        example: "'iShares Core S&P 500 UCITS ETF' indica chiaramente indice (S&P 500), emittente (iShares) e wrapper UCITS (Europa).",
      },
      category: {
        formula: "Nessuna formula: categoria assegnata da un catalogo interno che raggruppa i ticker per tema o asset class.",
        purpose: "Permette di filtrare o escludere rapidamente famiglie di ETF con profilo di rischio simile.",
        example: "Escludendo la categoria leveragedInverse rimuovi in un colpo solo tutti gli ETF a leva/inversi, spesso poco adatti a strategie di lungo periodo.",
      },
      trend: {
        formula: "Forte se Prezzo > SMA20 > SMA50 > SMA200 (allineamento rialzista completo su 3 medie). Debole se Prezzo <= SMA20 e Prezzo <= SMA50 e SMA20 <= SMA50. In tutti gli altri casi: Neutro.",
        purpose: "Sintetizza in un'unica etichetta la struttura del trend su tre orizzonti (breve/medio/lungo) invece di dover confrontare a mente tre medie mobili.",
        example: "Prezzo 104, SMA20 100, SMA50 98, SMA200 90: tutte le condizioni sono soddisfatte (104>100>98>90) => Forte. Se SMA200 fosse 105 l'allineamento pieno non c'e piu e l'etichetta scende a Neutro anche con prezzo sopra SMA20: per questo un ETF volatile o in recupero (es. materie prime/minerari) resta spesso 'Neutro' pur avendo momentum recente positivo.",
      },
      rsi14: {
        formula: "RSI = 100 - (100 / (1 + RS)), con RS = media guadagni giornalieri 14g / media perdite giornaliere 14g (media semplice, non esponenziale).",
        purpose: "Misura se il movimento recente e trainato piu da rialzi o ribassi, individuando ipercomprato (oltre 70) o ipervenduto (sotto 35 in questo screener).",
        example: "Media guadagni 1.4, media perdite 0.7 => RS=2 => RSI=66.67: momentum positivo ma non ancora a livelli estremi (100).",
      },
      positive10: {
        formula: "Conteggio dei giorni in cui Close_t > Close_(t-1), su una finestra di 10 sedute.",
        purpose: "Misura la persistenza (non l'intensita) del movimento nel brevissimo periodo.",
        example: "8/10 significa che l'80% delle ultime 10 sedute ha chiuso in rialzo.",
      },
      positive20: {
        formula: "Conteggio dei giorni in cui Close_t > Close_(t-1), su una finestra di 20 sedute.",
        purpose: "Versione estesa di Positivi10, meno sensibile a un singolo picco isolato.",
        example: "14/20 (70%) conferma un bias rialzista piu robusto rispetto a un 8/10 isolato.",
      },
      streak: {
        formula: "Numero di chiusure consecutive positive piu recenti (si ferma al primo giorno negativo o piatto).",
        purpose: "Evidenzia se il movimento e in fase di accelerazione ininterrotta oppure alterna su e giu.",
        example: "Sequenza + + + - + + => streak attuale 2 (le ultime due sedute), anche se nella finestra piu ampia ci sono stati 5 giorni positivi su 6.",
      },
      distanceSma20: {
        formula: "((Prezzo / SMA20) - 1) * 100.",
        purpose: "Misura quanto il prezzo si e allontanato dalla sua media mobile breve: valori molto alti, in positivo o negativo, segnalano un possibile eccesso statistico.",
        example: "Prezzo 105, SMA20 100 => +5% (trend ordinato). Prezzo 130, SMA20 100 => +30% (forte estensione: nello Score questo viene trattato come rischio, non come premio).",
      },
      distanceSma200: {
        formula: "((Prezzo / SMA200) - 1) * 100.",
        purpose: "Misura la distanza dalla tendenza strutturale di lungo periodo. Per ETF azionari globali, un ritracciamento moderato tra -3% e -8% sotto SMA200 puo indicare una finestra accumulativa, ma non e una garanzia.",
        example: "Prezzo 96, SMA200 100 => -4%: prezzo leggermente sotto la media di lungo periodo, da valutare con drawdown, regime SMA50/200 e qualita del fondo.",
      },
      smaCross: {
        formula: "Golden regime se SMA50 > SMA200; Death regime se SMA50 < SMA200. Il cross e il cambio di questa relazione; * indica un cross entro 5 sedute.",
        purpose: "Conferma il regime di lungo periodo e rende visibile quando la relazione tra medie veloci e lente e cambiata di recente.",
        example: "SMA50 102 e SMA200 100 => Golden regime. Se il passaggio e avvenuto tre sedute fa, la colonna mostra Golden * e il dialog Status riporta data e sedute trascorse.",
      },
      rvol: {
        formula: "Volume di oggi / media del volume delle ultime 20 sedute.",
        purpose: "Verifica se un movimento di prezzo e supportato da un aumento reale della partecipazione degli scambi, o avviene con volumi scarsi (meno affidabile).",
        example: "Volume oggi 3.0M contro media 1.5M => RVOL 2.0x: la mossa ha piu peso rispetto a una giornata normale.",
      },
      volatility20d: {
        formula: "Deviazione standard dei rendimenti giornalieri delle ultime 20 sedute, annualizzata moltiplicando per la radice di 252 (giorni di borsa in un anno).",
        purpose: "Quantifica il rischio a breve termine, utile per confrontare ETF con oscillazioni molto diverse (es. bond fund vs ETF su materie prime).",
        example: "Deviazione standard giornaliera 0.9% => volatilita annualizzata ~14.3%. Con deviazione 2.2% (tipica di settori/minerari/leva) sale a ~34.9%: nello Score la volatilita elevata viene penalizzata, anche con rendimento positivo.",
      },
      drawdownFromAth: {
        formula: "((Prezzo corrente / massimo storico disponibile) - 1) * 100.",
        purpose: "Misura la perdita corrente dai massimi storici, distinta dal Max DD 52W che rappresenta la peggior discesa interna all'ultimo anno. Aiuta a definire scaglioni di ingresso durante correzioni profonde.",
        example: "ATH 120 e prezzo 90 => -25%: l'ETF quota il 25% sotto il massimo storico disponibile.",
      },
      range52wPosition: {
        formula: "((Prezzo - minimo 52W) / (massimo 52W - minimo 52W)) * 100.",
        purpose: "Colloca il prezzo nel canale annuale. Valori tra 20% e 40% indicano prossimita ai minimi annuali senza essere necessariamente su nuovi minimi.",
        example: "Minimo 80, massimo 120, prezzo 92 => 30%: l'ETF e nel terzo basso del proprio range a 52 settimane.",
      },
      distance52wHigh: {
        formula: "((Prezzo / Massimo delle ultime 252 sedute) - 1) * 100.",
        purpose: "Mostra quanto l'ETF e vicino o lontano dal proprio massimo annuale: la vicinanza ai massimi e spesso associata a forza relativa.",
        example: "Massimo 100, prezzo 97 => -3% (vicino ai massimi). Massimo 100, prezzo 72 => -28% (ancora lontano, magari in fase di recupero).",
      },
      maxDrawdown52w: {
        formula: "Per ogni giorno si calcola (Prezzo / massimo osservato fino a quel giorno - 1) * 100; il Max Drawdown e il valore piu negativo trovato negli ultimi 252 giorni.",
        purpose: "Misura la peggiore perdita che un investitore avrebbe subito nell'ultimo anno partendo dal punto peggiore, utile per valutare la tenuta richiesta per detenere l'ETF.",
        example: "Da un picco di 120 a un minimo successivo di 90 => drawdown -25%.",
      },
      netAssets: {
        formula: "Nessuna formula: dato fornito dal provider (patrimonio gestito = quote in circolazione * NAV).",
        purpose: "Fondi piu grandi tendono ad avere maggiore liquidita e spread piu stretti, riducendo i costi impliciti di negoziazione.",
        example: "Un ETF da 20B $ generalmente ha uno spread bid/ask piu contenuto rispetto a uno da 70M $.",
      },
      score: {
        formula: "Punteggio additivo 0-100 (poi troncato a 100): +12 se Prezzo>SMA20; +10 se SMA20>SMA50; +10 se SMA50>SMA200; fino a +20 da RSI14 (RSI 35 => 0 punti, RSI>=61 satura a 20); fino a +18 da Positivi20 (20/20 giorni positivi => 18 punti); fino a +10 da RVOL (RVOL>=1.63 satura a 10); fino a +10 da Volatilita20D, in modo inverso (piu bassa e meglio: da 35% in su, 0 punti); fino a +10 da Distanza SMA20, in modo simmetrico (il massimo si ha quando il prezzo e vicino alla SMA20, e cala sia se il prezzo e molto sopra sia se e molto sotto); infine fino a +5 punti di qualita in base a masse gestite, costo (TER) ed eta del fondo.",
        purpose: "Riassume in un unico numero trend tecnico, momentum, rischio e qualita del fondo, per confrontare rapidamente molti ETF senza dover leggere ogni singola colonna.",
        example: "Prezzo>SMA20 (+12), SMA20>SMA50 (+10), SMA50>SMA200 (+10), RSI 55 => +15.4, Positivi20=14/20 => +12.6, RVOL 1.2 => +4.8, Vol20D 22% => +2.1, Dist.SMA20 6% => +6, Qualita 3 => totale ~76. Nota importante: lo Score NON include la stagionalità (disponibile nella pagina dedicata) e penalizza sia l'eccesso di volatilita sia le forti estensioni dal prezzo medio: per questo ETF a leva o su materie prime/minerari (es. URA) restano spesso su punteggi contenuti anche con un trend di fondo forte.",
      },
      status: {
        formula: "Ogni metrica (trend, RSI14, Positivi20, Dist SMA20, RVOL, Vol20D, 52W High, Max DD 52W, rendimento 1M, qualita del fondo) assegna un voto da -3 a +3 con una motivazione testuale. La somma dei voti decide l'etichetta: >=9 Strong Buy, >=3 Buy, >=-3 Hold, altrimenti Sell. Strong Buy richiede inoltre un Trend Forte confermato; un Trend Forte non puo mai risultare Sell.",
        purpose: "Trasforma tutte le metriche dello screener in un giudizio operativo immediato (Strong Buy/Buy/Hold/Sell), mostrando comunque il ragionamento completo dietro l'etichetta.",
        example: "Trend Forte (+3), RSI14 62 (+2), Positivi20 15/20 (+2), Dist SMA20 +4% (+1), RVOL 1.4x (+1), Vol20D 16% (+1), 52W High -3% (+2), Max DD 52W -9% (+1) => totale 13 => Strong Buy; ogni voto compare come motivazione nel dialog di dettaglio.",
      },
      dailyReturn: {
        formula: "((Close_oggi / Close_ieri) - 1) * 100.",
        purpose: "Cattura variazioni improvvise (notizie, dati macro, movimenti dell'indice sottostante) nella singola seduta.",
        example: "102 vs 100 => +2.00%: da leggere insieme a RVOL per capire se e un movimento genuino o rumore di poco volume.",
      },
      threeDayReturn: {
        formula: "((Close_oggi / Close_3 sedute fa) - 1) * 100.",
        purpose: "Riduce il rumore di un singolo giorno e mostra se il movimento ha continuita nel brevissimo periodo.",
        example: "103.5 vs 100 => +3.50% su 3 sedute.",
      },
      weekReturn: {
        formula: "((Close_oggi / Close_5 sedute fa) - 1) * 100 (5 sedute = una settimana di borsa).",
        purpose: "Offre una vista settimanale piu stabile del solo rendimento giornaliero.",
        example: "106 vs 100 => +6.00% in una settimana.",
      },
      monthReturn: {
        formula: "((Close_oggi / Close_di circa 21 sedute fa) - 1) * 100.",
        purpose: "Alimenta anche la classifica di forza relativa; un rendimento alto o basso non dimostra un flusso di capitale.",
        example: "109 vs 100 => +9.00% nell'ultimo mese.",
      },
      year1Return: {
        formula: "((Close_oggi / Close_di circa 252 sedute fa) - 1) * 100, dove Close e il prezzo di chiusura non rettificato di Yahoo Finance.",
        purpose: "Misura il rendimento di prezzo sull'ultimo anno, confrontabile con la quotazione esposta da Yahoo Finance e JustETF.",
        example: "128 vs 100 => +28% nell'ultimo anno. I dividendi non vengono reinvestiti nel calcolo.",
      },
      year3Return: {
        formula: "((Close_oggi / Close_di circa 3 anni fa) - 1) * 100, su prezzi di chiusura non rettificati.",
        purpose: "Aiuta a distinguere forza strutturale da fasi brevi favorevoli, su un orizzonte di medio periodo.",
        example: "160 vs 100 => +60% cumulato in 3 anni. Trattandosi di rendimento totale (dividendi reinvestiti), puo risultare piu alto del rendimento di solo prezzo riportato da TradingView.",
      },
      year5Return: {
        formula: "((Close_oggi / Close_di circa 5 anni fa) - 1) * 100, su prezzi di chiusura non rettificati.",
        purpose: "Utile per confrontare la resilienza di un ETF attraverso un ciclo di mercato piu completo.",
        example: "210 vs 100 => +110% cumulato in 5 anni. Su orizzonti lunghi lo scarto rispetto al rendimento di solo prezzo (es. TradingView) diventa piu marcato per effetto della capitalizzazione dei dividendi.",
      },
      year10Return: {
        formula: "((Close_oggi / Close_di circa 10 anni fa) - 1) * 100, su prezzi di chiusura non rettificati.",
        purpose: "Misura la capacita del tema o dell'indice di creare valore nel lungo periodo, dividendi inclusi.",
        example: "330 vs 100 => +230% cumulato in 10 anni. Esempio reale: GREK mostra un 10Y molto piu alto in questa app che su TradingView perche qui i dividendi sono reinvestiti nel calcolo, mentre il grafico prezzi di TradingView di default non li include.",
      },
      seasonality: {
        formula: "Per ogni possibile finestra dell'anno che comprende la data odierna si calcola il rendimento medio e la percentuale di anni positivi (success rate) su 10/15/20 anni di storico; la finestra e 'allineata' se rendimento medio > 0 e success rate >= soglia impostata (default 60%) in tutte le profondita.",
        purpose: "Aggiunge un contesto storico/statistico indipendente dai segnali tecnici: un ETF puo avere trend o score modesti ma trovarsi comunque in un periodo dell'anno storicamente favorevole (o viceversa).",
        example: "11 anni positivi su 15 => success rate 73.3%: se e sopra la soglia impostata, il pallino diventa verde (allineata); altrimenti giallo (attenzione) o grigio (nessuna finestra valida).",
      },
      borsa: {
        formula: "Nessuna formula: campo anagrafico (exchange) fornito dal provider dati.",
        purpose: "Aiuta a conoscere orari di negoziazione, valuta di scambio e liquidita attesa, importante per ordini intraday o in apertura/chiusura mercato.",
        example: "Un ETF quotato su NASDAQ segue orari e festivita USA; uno su Borsa Italiana segue orari e festivita italiane/europee.",
      },
    },
  },
  en: {
    pageTitle: "ETF Performance Screener",
    pageSubtitle: "Momentum, trend, volume, and risk for comparing ETFs",
    langItalian: "Italian",
    langEnglish: "English",
    guideButton: "Guide",
    chartLinkTitle: "Open TradingView chart",
    cookieTitle: "Cookie preferences",
    cookieBody: "We use technical cookies only to save visible columns and sorting. This prompt is shown only the first time.",
    cookieAccept: "Accept technical cookies",
    cookieReject: "Continue without cookies",
    selectColumnsButton: "Select columns",
    columnsTitle: "Visible columns",
    columnsHint: "Choose which columns are shown in the table. Preferences are automatically saved.",
    presetEssential: "Essential preset",
    presetAll: "Show all",
    closeColumns: "Close selector",
    showFilters: "Show filters",
    hideFilters: "Hide filters",
    githubTitle: "Open GitHub repository",
    searchLabel: "Search",
    searchPlaceholder: "Ticker, name, or category...",
    showOnlyLabel: "Show only category",
    allCategories: "All categories",
    excludeLabel: "Exclude categories",
    excludePlaceholder: "Categories to exclude",
    clearExcluded: "Clear",
    selectedCount: (n) => `${n} selected`,
    aumMinLabel: "Minimum AUM (millions)",
    aumPlaceholder: "Ex. 500",
    terMaxLabel: "Maximum TER (%)",
    terPlaceholder: "Ex. 0.50",
    missingLabel: "Missing AUM/TER data",
    include: "Include",
    exclude: "Exclude",
    minSuccessLabel: "Min seasonal success rate (%)",
    resetFilters: "Reset filters",
    filterButtonLabel: "Filter column",
    filterMin: "Min",
    filterMax: "Max",
    filterClear: "Clear filter",
    filterSearchPlaceholder: "Search value...",
    filterNoOptions: "No values",
    filterShowMore: "Show more",
    refreshQuotes: "Refresh quotes",
    capitalFlows: "Relative strength",
    simulations: "Simulations",
    buy: "Buy",
    buyTitle: "Add simulation",
    buyQuantity: "Quantity",
    buyPrice: "Purchase price",
    buyConfirm: "Record purchase",
    simulationsTitle: "Purchase simulations",
    simulationsHint: "Purchase metrics are frozen; return uses the latest available quote.",
    simulationDate: "Purchase date",
    currentPrice: "Current price",
    investment: "Invested",
    currentValue: "Current value",
    returnSinceBuy: "Return",
    frozenMetrics: "Metrics at purchase",
    removeSimulation: "Remove simulation",
    futureSeasonality: "Future seasonality",
    analyzeFiltered: "Analyze filtered ETF seasonality",
    hint: "This screener combines momentum, trend, volume, and risk. Seasonality is on its dedicated page.",
    scrollHint: "Tip: scroll horizontally to view all columns.",
    statusLoading: "loading in progress...",
    statusSeasonality: (done, total) => `seasonality ${done}/${total}`,
    statusLoaded: (loaded, total, shown) => `Loaded ${loaded}/${total || "..."} ETFs · ${shown} results`,
    statusError: "Error",
    noResults: "No ETFs match the active filters.",
    modalClose: "Close",
    flowTitle: "Relative strength",
    flowHint: "Rankings based on returns do not measure capital inflows or outflows.",
    flowIn: "Highest returns",
    flowOut: "Lowest returns",
    noData: "No data available.",
    aligned: "Aligned",
    watch: "Watch",
    detail: "Details",
    legalTitle: "Legal disclaimer",
    legalBody:
      "The undersigned shall not be held liable for any indirect, consequential, or incidental damages, including, by way of example only, loss of profits or earnings, business interruption, or loss of data arising from the use of, inability to use, or reliance on the materials contained on this site.",
    legalBody2:
      "All content is provided for informational and educational purposes only and does not constitute financial advice or investment solicitation.",
    dataSourceNote: "Market data provided by Yahoo Finance.",
    guide: {
      title: "Application guide",
      intro:
        "This application is a dynamic ETF screener: it gathers market data, normalizes it, and converts it into practical metrics to compare strength, risk, and seasonality.",
      sections: [
        {
          title: "How it works at a glance",
          items: [
            "The backend fetches quote/history data and computes indicators such as RSI, trend structure, drawdown, and multi-horizon returns.",
            "The main table displays each ETF as a comparable row that you can sort and filter.",
            "Action buttons open deeper views; seasonality has a dedicated page.",
          ],
        },
        {
          title: "Filters: field by field",
          items: [
            "Search: filters by ticker, ETF name, or category.",
            "Show only category: limits results to a single category.",
            "Exclude categories: checkbox multi-select that removes multiple categories at once.",
            "Minimum AUM (millions): excludes funds below your size threshold.",
            "Maximum TER (%): removes ETFs with costs above your threshold.",
            "Missing AUM/TER data: choose whether incomplete rows are included or excluded.",
          ],
        },
        {
          title: "Main actions",
          items: [
            "Reset filters: clears all active filter criteria.",
            "Refresh quotes: forces a server-side market data refresh.",
            "Relative strength: compares ETF returns over the selected period, without measuring capital flows.",
            "Future seasonality: searches the watchlist, selected tickers or catalog.",
          ],
        },
        {
          title: "Reading the table and columns",
          items: [
            "Column headers are sortable; click to switch ascending/descending order.",
            "Trend, RSI, Positive days, Streak, RVOL, and Volatility describe short-term momentum and risk.",
            "52W High and Max DD 52W describe distance from highs and downside severity.",
            "Score combines multiple signals into a single 0-100 ranking value.",
            "Status turns trend, RSI, volume, risk, and momentum into a Strong Buy/Buy/Hold/Sell call; click the badge to open the dialog with the full analysis.",
            "Click a ticker to open the seasonality page with that fund selected.",
          ],
        },
        {
          title: "Core metrics: detailed practical guide",
          items: [
            "Ticker: short fund identifier. Practical example: VOO, IVV, and SPY all target S&P 500, but each has different issuer, liquidity profile, and cost structure; ticker precision prevents order-entry mistakes.",
            "ETF name: full provider/index/structure context. Practical example: two products mentioning Nasdaq 100 may differ by domicile, replication method, and trading currency; full name prevents strategy mismatch.",
            "Category: strategy or asset-class bucket. Practical example: excluding leveragedInverse and focusing on broadMarketUS plus bonds can materially reduce average portfolio variance in the scan.",
            "Trend: actual rule based on 3 moving averages. Strong if Price > SMA20 > SMA50 > SMA200; Weak if price is below both SMA20 and SMA50 and SMA20 is below SMA50; otherwise Neutral. Example: Price 104, SMA20 100, SMA50 98, SMA200 90 => Strong. With SMA200 at 105 the same setup would become Neutral: this is why volatile or recovering ETFs (e.g. commodities/mining) often stay 'Neutral' even with positive recent momentum.",
            "RSI 14: formula RSI = 100 - (100 / (1 + RS)), RS = avg gains 14d / avg losses 14d. Numeric example: avg gain 1.4, avg loss 0.7 => RS=2 => RSI=66.67. Higher values show thrust but may also imply pullback risk.",
            "Positive 10D: formula Pos10 = sum of indicators [Close_t > Close_{t-1}] across 10 sessions. Example: 8/10 means 80% of recent days closed up, a strong very-short-term persistence signal.",
            "Positive 20D: same computation on 20 sessions. Example: 14/20 (70%) is usually more robust than an isolated short burst.",
            "Streak 20D: consecutive up-close count in the recent window. Example sequence + + + - + + gives current streak 2 and recent max 3; expanding streaks can signal acceleration.",
            "Dist SMA20: formula Dist% = ((Price / SMA20) - 1) * 100. Example: Price 105 and SMA20 100 => +5%; readings near +12/+15% may indicate overextension and mean-reversion vulnerability.",
            "RVOL: formula RVOL = today volume / average 20d volume. Example: 3.0M vs 1.5M => 2.0x; breakouts with RVOL > 1.8x are typically more credible than moves at 0.7x.",
            "Vol 20D: formula annualized vol = stdev(20 daily returns) * sqrt(252) * 100. Example: stdev 0.9% => vol ~14.3%; stdev 2.2% => vol ~34.9%. Use it to compare return opportunity versus risk budget.",
            "52W High: formula Dist52W% = ((Price / High_52w) - 1) * 100. Example: High 100 to Price 97 => -3%; to 72 => -28%. Smaller gaps often indicate stronger relative leadership.",
            "Max DD 52W: formula DD_t = ((Price_t / running_peak_t) - 1) * 100, Max DD = minimum DD_t over 52 weeks. Example: peak 120, trough 90 => -25%. This quantifies downside severity under stress.",
            "AUM: total managed capital (shares outstanding * NAV). Example: a 20B ETF usually offers deeper books and tighter spreads than a 70M ETF, with direct slippage implications.",
            "Score: additive 0-100 ranking (capped at 100): +12 Price>SMA20, +10 SMA20>SMA50, +10 SMA50>SMA200, up to +20 from RSI14, up to +18 from Positive20, up to +10 from RVOL, up to +10 from Volatility20D (lower is better), up to +10 from Distance from SMA20 (penalized both above and below), up to +5 quality points (AUM/TER/age). Seasonality is NOT included in Score. Example: aligned SMAs (+32), RSI 55 (+15.4), Positive20 14/20 (+12.6), RVOL 1.2 (+4.8), Vol20D 22% (+2.1), Dist.SMA20 6% (+6), Quality 3 => total ~76.",
            "Status: Strong Buy/Buy/Hold/Sell call computed by summing a weighted vote per metric (trend, RSI14, Positive20, Dist SMA20, RVOL, Vol20D, 52W High, Max DD 52W, 1M return, fund quality); the total maps to the label and every vote becomes a readable reason in the detail dialog.",
            "1D return: formula R_1D% = ((Close_t / Close_{t-1}) - 1) * 100. Example: 102 vs 100 => +2.00%. Best interpreted with RVOL to avoid overreacting to thin-volume moves.",
            "3D return: formula R_3D% = ((Close_t / Close_{t-3}) - 1) * 100. Example: 103.5 vs 100 => +3.50%. It reduces one-day noise and validates follow-through.",
            "1W return: formula R_1W% = ((Close_t / Close_{t-5}) - 1) * 100. Example: 106 vs 100 => +6.00%. The same gain with lower volatility is usually higher quality.",
            "1M return: return since approximately one calendar month earlier. Example: 109 vs 100 => +9.00%. This metric can feed the relative strength ranking.",
            "1Y return: formula R_1Y% = ((Close_t / Close_{t-252}) - 1) * 100 approx. Example: 128 vs 100 => +28%. Useful to assess annual trend quality beyond tactical noise.",
            "3Y return: formula R_3Y% = ((Close_t / Close_{t-756}) - 1) * 100 approx. Example: 160 vs 100 => +60% cumulative. Helps separate structural winners from short-lived moves.",
            "5Y return: formula R_5Y% = ((Close_t / Close_{t-1260}) - 1) * 100 approx. Example: 210 vs 100 => +110% cumulative. Good for comparing resilience across full cycles.",
            "10Y return: formula R_10Y% = ((Close_t / Close_{t-2520}) - 1) * 100 approx. Example: 330 vs 100 => +230% cumulative. Captures long-run compounding power of the theme/index.",
            "Seasonal win rate: percentage of historical windows with positive returns; sample count and coverage are essential to interpreting it.",
            "Exchange: listing venue. Practical example: NYSE, NASDAQ, and Borsa Italiana differ in opening windows, spread behavior, and intraday liquidity patterns.",
          ],
        },
        {
          title: "Seasonality details",
          items: [
            "Open the seasonality page, run an analysis and expand a result's statistics.",
            "Compare returns and win rates over 10/15/20/30 years where history is sufficient.",
            "All days shows the full day-level table with average, median, best/worst day, and sample count.",
            "Months provides monthly aggregates to spot seasonally strong or weak periods.",
          ],
        },
        {
          title: "Relative strength view",
          items: [
            "The rankings compare returns over the selected period, alongside relative volume and score.",
            "Average category strength is an average of available ETF returns, not a measure of capital flows.",
            "Returns and trading volume do not reveal actual transfers into or out of funds.",
          ],
        },
        {
          title: "Secondary page: Future seasonality",
          items: [
            "Search for future windows within a range or analyze an exact period, showing historical coverage.",
            "Bull/bear uses SPY and its SMA200 on the historical window's first session.",
            "Searching the same historical data can overstate results; it is not a forecast.",
          ],
        },
      ],
      metricsButton: "Metric details",
      metricsIntro: "Select a metric to see its formula, why it is used, and a detailed practical example.",
      backToGuide: "Back to guide",
      backToMetrics: "Back to metric list",
      metricFormulaLabel: "Formula:",
      metricPurposeLabel: "Why it is used:",
      metricExampleLabel: "Practical example:",
      close: "Close",
    },
    trendStrong: "Strong",
    trendNeutral: "Neutral",
    trendWeak: "Weak",
    statusLabels: {
      strong_buy: "Strong Buy",
      buy: "Buy",
      hold: "Hold",
      sell: "Sell",
    },
    statusModalHint: "Metric-by-metric analysis behind this rating.",
    statusPointsLabel: "Signal score",
    columns: {
      ticker: "Ticker",
      name: "ETF name",
      category: "Category",
      insights: "Context",
      ter: "TER %",
      currency: "Currency",
      trend: "Trend",
      status: "Status",
      rsi14: "RSI 14",
      positive10: "Positive 10D",
      positive20: "Positive 20D",
      streak: "Streak 20D",
      distanceSma20: "Dist SMA20",
      distanceSma200: "Dist SMA200",
      smaCross: "SMA50/200 Cross",
      rvol: "RVOL",
      volatility20d: "Vol 20D",
      drawdownFromAth: "Drawdown from ATH",
      range52wPosition: "52W Range Position",
      distance52wHigh: "52W High",
      maxDrawdown52w: "Max DD 52W",
      netAssets: "AUM",
      score: "Score",
      price: "Price",
      dailyReturn: "1D",
      threeDayReturn: "3D",
      weekReturn: "1W",
      monthReturn: "1M",
      year1Return: "1Y",
      year3Return: "3Y",
      year5Return: "5Y",
      year10Return: "10Y",
      seasonality: "Seasonality",
      borsa: "Exchange",
    },
    columnHelp: {
      ticker: "ETF symbol for quick identification.",
      name: "Full listed fund name.",
      category: "Fund category by area or strategy.",
      trend: "Trend status based on moving averages.",
      status: "Strong Buy/Buy/Hold/Sell call based on all metrics; click for the full breakdown.",
      rsi14: "Relative strength over 14 periods.",
      positive10: "Positive days over last 10 sessions.",
      positive20: "Positive days over last 20 sessions.",
      streak: "Consecutive recent positive days.",
      distanceSma20: "Percent distance from 20-day average.",
      distanceSma200: "Percent distance from the 200-day simple moving average.",
      smaCross: "SMA50/SMA200 regime and latest cross; * marks a signal in the last 5 sessions.",
      rvol: "Relative volume vs 20-day average.",
      volatility20d: "20-day annualized volatility.",
      drawdownFromAth: "Current drawdown from the available all-time high.",
      range52wPosition: "Current price position between the 52-week low and high.",
      distance52wHigh: "Distance from yearly high.",
      maxDrawdown52w: "Worst drawdown over last year.",
      netAssets: "Assets under management.",
      score: "Synthetic 0-100 score.",
      price: "Latest available closing price on the listing exchange.",
      dailyReturn: "Last day performance.",
      threeDayReturn: "Last 3 sessions performance.",
      weekReturn: "Last week performance.",
      monthReturn: "Last month performance.",
      year1Return: "Price return over the last 12 months.",
      year3Return: "Cumulative price return over the last 3 years.",
      year5Return: "Cumulative price return over the last 5 years.",
      year10Return: "Cumulative price return over the last 10 years.",
      seasonality: "Alignment with favorable seasonal windows.",
      borsa: "Listing exchange.",
    },
    tooltip: {
      trend: "Trend",
      rsi14: "RSI 14",
      positive: "Positive 10/20 days",
      streak: "Streak 20D",
      distSma20: "Distance from SMA20",
      rvol: "Relative volume",
      vol20d: "Volatility 20D",
      high52: "Distance 52W High",
      maxDd: "Max Drawdown 52W",
      aum: "AUM",
      score: "ETF Score 0-100",
      d1: "1 day",
      d3: "3 days",
      w1: "1 week",
      m1: "1 month",
      seasonality: "Seasonality alignment",
    },
    tooltipBody: {
      trend:
        "Actual rule: Strong if Price > SMA20 > SMA50 > SMA200 (full bullish alignment across 3 averages); Weak if Price <= SMA20 and Price <= SMA50 and SMA20 <= SMA50; otherwise Neutral. Example: Price 104, SMA20 100, SMA50 98, SMA200 90 => Strong. If SMA200 were 105 the label would drop to Neutral even with a strong price.",
      rsi14:
        "Formula: RSI = 100 - (100 / (1 + RS)), with RS = avg gains 14d / avg losses 14d. Example: avg gain 1.2, avg loss 0.6 => RS=2 => RSI=66.67.",
      positive:
        "Formula: Positive N = count[(Close_t - Close_{t-1}) > 0] over N sessions. Example: 8 positive days out of 10 and 14 out of 20 indicates persistent upside pressure.",
      streak:
        "Formula: streak = most recent consecutive run k where (Close_i - Close_{i-1}) > 0. Example signs + + + - + => current streak 1, recent max 3.",
      distSma20:
        "Formula: Dist SMA20 % = ((Price / SMA20) - 1) * 100. Example: Price 105, SMA20 100 => +5%; Price 94 => -6%.",
      rvol:
        "Formula: RVOL = today volume / average 20d volume. Example: 2.4M / 1.2M = 2.0x (high participation); 0.7x means below-average participation.",
      vol20d:
        "Formula: annualized 20D vol = stdev(20 daily returns) * sqrt(252) * 100. Example: stdev 1.1% => 0.011*sqrt(252)=17.46% annualized.",
      high52:
        "Formula: Dist 52W High % = ((Price / High_52w) - 1) * 100. Example: Price 98, High 100 => -2%; Price 75 => -25%.",
      maxDd:
        "Formula: DD_t = ((Price_t / running_peak_t) - 1) * 100; Max DD = minimum DD_t over 52 weeks. Example: drop from 120 to 90 => -25%.",
      aum: "AUM is total capital managed by the fund (shares outstanding * NAV). Example: 25B funds often trade with tighter spreads than 80M funds.",
      score:
        "Actual formula (sum of partial scores, capped at 100): +12 if Price>SMA20; +10 if SMA20>SMA50; +10 if SMA50>SMA200; up to +20 from RSI14; up to +18 from Positive20; up to +10 from RVOL; up to +10 from Volatility20D (lower is better); up to +10 from Distance from SMA20 (penalized both above and below); up to +5 quality points (AUM/TER/fund age). Seasonality is NOT included in Score. Example: aligned SMAs (+32), RSI 55 (+15.4), Positive20 14/20 (+12.6), RVOL 1.2 (+4.8), Vol20D 22% (+2.1), Dist.SMA20 6% (+6), Quality 3 => total ~76.",
      d1: "Formula: 1D % = ((Close_t / Close_{t-1}) - 1) * 100. Example: 102 vs 100 => +2.00%.",
      d3: "Formula: 3D % = ((Close_t / Close_{t-3}) - 1) * 100. Example: 103.5 vs 100 => +3.50%.",
      w1: "Formula: 1W % = ((Close_t / Close_{t-5}) - 1) * 100. Example: 106 vs 100 => +6.00%.",
      m1: "Formula: 1M % = ((Close_t / Close_{t-21}) - 1) * 100 approx. Example: 109 vs 100 => +9.00%.",
      seasonality:
        "Aligned when current date is inside a window with average return > 0 and success rate >= threshold (for example 60%) across 10/15/20-year depths. Example: 11 positive years out of 15 => 73.3%.",
    },
    metricDetails: {
      ticker: {
        formula: "No formula: it is the identifier symbol assigned by the listing venue.",
        purpose: "Uniquely identifies the instrument to buy or monitor, avoiding confusion between ETFs with similar names or strategies.",
        example: "VOO, IVV, and SPY all track the S&P 500 but are issued by different companies (Vanguard, iShares, State Street): the ticker is the only safe way to know exactly which one you are selecting.",
      },
      name: {
        formula: "No formula: full fund name returned by the data provider.",
        purpose: "Helps understand provider, tracked index, and fund structure without searching elsewhere.",
        example: "'iShares Core S&P 500 UCITS ETF' clearly states the index (S&P 500), issuer (iShares), and UCITS wrapper (Europe).",
      },
      category: {
        formula: "No formula: category assigned by an internal catalog grouping tickers by theme or asset class.",
        purpose: "Lets you quickly filter or exclude ETF families with a similar risk profile.",
        example: "Excluding the leveragedInverse category instantly removes every leveraged/inverse ETF, often unsuitable for long-term strategies.",
      },
      trend: {
        formula: "Strong if Price > SMA20 > SMA50 > SMA200 (full bullish alignment across 3 averages). Weak if Price <= SMA20 and Price <= SMA50 and SMA20 <= SMA50. Otherwise: Neutral.",
        purpose: "Summarizes trend structure across three horizons (short/medium/long) into a single label instead of comparing three moving averages manually.",
        example: "Price 104, SMA20 100, SMA50 98, SMA200 90: all conditions hold (104>100>98>90) => Strong. If SMA200 were 105, full alignment is lost and the label drops to Neutral even with price above SMA20: this is why a volatile or recovering ETF (e.g. commodities/mining) often stays 'Neutral' despite positive recent momentum.",
      },
      rsi14: {
        formula: "RSI = 100 - (100 / (1 + RS)), with RS = average daily gains over 14d / average daily losses over 14d (simple average, not exponential).",
        purpose: "Measures whether recent movement is driven more by gains or losses, flagging overbought (above 70) or oversold (below 35 in this screener) conditions.",
        example: "Average gain 1.4, average loss 0.7 => RS=2 => RSI=66.67: positive momentum but not yet at extreme levels (100).",
      },
      positive10: {
        formula: "Count of days where Close_t > Close_(t-1), over a 10-session window.",
        purpose: "Measures persistence (not intensity) of the move over the very short term.",
        example: "8/10 means 80% of the last 10 sessions closed up.",
      },
      positive20: {
        formula: "Count of days where Close_t > Close_(t-1), over a 20-session window.",
        purpose: "Extended version of Positive10, less sensitive to a single isolated spike.",
        example: "14/20 (70%) confirms a more robust bullish bias than an isolated 8/10.",
      },
      streak: {
        formula: "Number of most recent consecutive positive closes (stops at the first negative or flat day).",
        purpose: "Highlights whether the move is accelerating without interruption or alternating up and down.",
        example: "Sequence + + + - + + => current streak 2 (the last two sessions), even though the wider window had 5 positive days out of 6.",
      },
      distanceSma20: {
        formula: "((Price / SMA20) - 1) * 100.",
        purpose: "Measures how far price has drifted from its short moving average: very high values, positive or negative, signal a possible statistical excess.",
        example: "Price 105, SMA20 100 => +5% (orderly trend). Price 130, SMA20 100 => +30% (strong overextension: the Score treats this as risk, not reward).",
      },
      distanceSma200: {
        formula: "((Price / SMA200) - 1) * 100.",
        purpose: "Measures distance from the structural long-term trend. A moderate pullback below SMA200 can be evaluated as a long-term accumulation context alongside risk measures.",
        example: "Price 96, SMA200 100 => -4%: slightly below the long-term average.",
      },
      smaCross: {
        formula: "Golden regime when SMA50 > SMA200; Death regime when SMA50 < SMA200. A cross is the change in this relation; * marks a cross within 5 sessions.",
        purpose: "Shows structural trend regime and highlights a recent transition between the two moving averages.",
        example: "SMA50 102 and SMA200 100 => Golden regime. A cross three sessions ago displays Golden *.",
      },
      rvol: {
        formula: "Today's volume / average volume of the last 20 sessions.",
        purpose: "Checks whether a price move is backed by real participation growth, or happens on thin volume (less reliable).",
        example: "Today's volume 3.0M vs average 1.5M => RVOL 2.0x: the move carries more weight than a normal session.",
      },
      volatility20d: {
        formula: "Standard deviation of the last 20 daily returns, annualized by multiplying by the square root of 252 (trading days in a year).",
        purpose: "Quantifies short-term risk, useful to compare ETFs with very different swings (e.g. a bond fund vs a commodity ETF).",
        example: "Daily stdev 0.9% => annualized volatility ~14.3%. With stdev 2.2% (typical for sector/mining/leveraged ETFs) it rises to ~34.9%: the Score penalizes high volatility even with a positive return.",
      },
      drawdownFromAth: {
        formula: "((Current price / available all-time high) - 1) * 100.",
        purpose: "Measures the current decline from the all-time high, separate from 52W maximum drawdown which measures the worst internal decline in the last year.",
        example: "ATH 120 and price 90 => -25%.",
      },
      range52wPosition: {
        formula: "((Price - 52W low) / (52W high - 52W low)) * 100.",
        purpose: "Places the price in its annual channel. Values between 20% and 40% are in the lower portion of the range.",
        example: "Low 80, high 120, price 92 => 30%.",
      },
      distance52wHigh: {
        formula: "((Price / 252-session high) - 1) * 100.",
        purpose: "Shows how close or far the ETF is from its yearly high: proximity to highs is often associated with relative strength.",
        example: "High 100, price 97 => -3% (near highs). High 100, price 72 => -28% (still far, possibly recovering).",
      },
      maxDrawdown52w: {
        formula: "For each day, DD_t = (Price_t / running peak so far - 1) * 100; Max Drawdown is the most negative value found over the last 252 days.",
        purpose: "Measures the worst loss an investor would have experienced over the last year starting from the worst point, useful to gauge the resilience required to hold the ETF.",
        example: "From a peak of 120 to a subsequent low of 90 => drawdown -25%.",
      },
      netAssets: {
        formula: "No formula: figure supplied by the data provider (assets under management = shares outstanding * NAV).",
        purpose: "Larger funds tend to have deeper liquidity and tighter spreads, reducing implicit trading costs.",
        example: "A 20B$ ETF usually has a tighter bid/ask spread than a 70M$ ETF.",
      },
      score: {
        formula: "Additive 0-100 score (capped at 100): +12 if Price>SMA20; +10 if SMA20>SMA50; +10 if SMA50>SMA200; up to +20 from RSI14 (RSI 35 => 0 points, RSI>=61 saturates at 20); up to +18 from Positive20 (20/20 positive days => 18 points); up to +10 from RVOL (RVOL>=1.63 saturates at 10); up to +10 from Volatility20D, inversely (lower is better: from 35% up, 0 points); up to +10 from Distance from SMA20, symmetrically (max when price is close to SMA20, drops both when far above and far below); finally up to +5 quality points based on AUM, cost (TER), and fund age.",
        purpose: "Summarizes technical trend, momentum, risk, and fund quality into a single number to quickly compare many ETFs without reading every column.",
        example: "Price>SMA20 (+12), SMA20>SMA50 (+10), SMA50>SMA200 (+10), RSI 55 => +15.4, Positive20=14/20 => +12.6, RVOL 1.2 => +4.8, Vol20D 22% => +2.1, Dist.SMA20 6% => +6, Quality 3 => total ~76. Important note: Score does NOT include seasonality (available on its dedicated page) and penalizes both excess volatility and strong extensions from the average price: this is why leveraged or commodity/mining ETFs (e.g. URA) often keep contained scores even with a strong underlying trend.",
      },
      status: {
        formula: "Each metric (trend, RSI14, Positive20, Dist SMA20, RVOL, Vol20D, 52W High, Max DD 52W, 1M return, fund quality) casts a -3 to +3 vote with a text reason. The sum of votes decides the label: >=9 Strong Buy, >=3 Buy, >=-3 Hold, otherwise Sell. Strong Buy additionally requires a confirmed Strong trend; a Strong trend can never be rated Sell.",
        purpose: "Turns every screener metric into an immediate actionable call (Strong Buy/Buy/Hold/Sell) while still exposing the full reasoning behind the label.",
        example: "Strong trend (+3), RSI14 62 (+2), Positive20 15/20 (+2), Dist SMA20 +4% (+1), RVOL 1.4x (+1), Vol20D 16% (+1), 52W High -3% (+2), Max DD 52W -9% (+1) => total 13 => Strong Buy; every vote appears as a reason in the detail dialog.",
      },
      dailyReturn: {
        formula: "((Today's Close / Yesterday's Close) - 1) * 100.",
        purpose: "Captures sudden changes (news, macro data, moves in the underlying index) within a single session.",
        example: "102 vs 100 => +2.00%: best read together with RVOL to see if it is a genuine move or thin-volume noise.",
      },
      threeDayReturn: {
        formula: "((Today's Close / Close 3 sessions ago) - 1) * 100.",
        purpose: "Reduces single-day noise and shows whether the move has short-term continuity.",
        example: "103.5 vs 100 => +3.50% over 3 sessions.",
      },
      weekReturn: {
        formula: "((Today's Close / Close 5 sessions ago) - 1) * 100 (5 sessions = one trading week).",
        purpose: "Provides a more stable weekly view than the single daily return.",
        example: "106 vs 100 => +6.00% over one week.",
      },
      monthReturn: {
        formula: "((Today's Close / Close about 21 sessions ago) - 1) * 100.",
        purpose: "Also feeds the relative strength ranking; a high or low return does not demonstrate a capital flow.",
        example: "109 vs 100 => +9.00% over the last month.",
      },
      year1Return: {
        formula: "((Today's Close / Close about 252 sessions ago) - 1) * 100, using Yahoo Finance's unadjusted closing price.",
        purpose: "Measures price return over the last year, comparable with the price shown by Yahoo Finance and JustETF.",
        example: "128 vs 100 => +28% over the last year. Dividends are not reinvested in this calculation.",
      },
      year3Return: {
        formula: "((Today's Close / Close about 3 years ago) - 1) * 100, on unadjusted closing prices.",
        purpose: "Helps separate structural strength from short-lived favorable phases, over a medium-term horizon.",
        example: "160 vs 100 => +60% cumulative over 3 years. Being a total return (dividends reinvested), it can be higher than the price-only return reported by TradingView.",
      },
      year5Return: {
        formula: "((Today's Close / Close about 5 years ago) - 1) * 100, on unadjusted closing prices.",
        purpose: "Useful to compare resilience across a more complete market cycle.",
        example: "210 vs 100 => +110% cumulative over 5 years. Over longer horizons the gap versus price-only returns (e.g. TradingView) becomes more pronounced due to dividend compounding.",
      },
      year10Return: {
        formula: "((Today's Close / Close about 10 years ago) - 1) * 100, on unadjusted closing prices.",
        purpose: "Measures the theme's or index's ability to create value over the long term, dividends included.",
        example: "330 vs 100 => +230% cumulative over 10 years. Real example: GREK shows a much higher 10Y figure here than on TradingView because dividends are reinvested in this calculation, while TradingView's default price chart does not include them.",
      },
      seasonality: {
        formula: "For every possible window of the year containing today's date, the average return and the percentage of positive years (success rate) are computed over 10/15/20 years of history; a window is 'aligned' if average return > 0 and success rate >= the configured threshold (default 60%) across all depths.",
        purpose: "Adds a historical/statistical context independent from technical signals: an ETF can have a modest trend or score but still sit in a historically favorable period of the year (or vice versa).",
        example: "11 positive years out of 15 => 73.3% success rate: if above the configured threshold, the dot turns green (aligned); otherwise yellow (watch) or gray (no valid window).",
      },
      borsa: {
        formula: "No formula: listing venue field supplied by the data provider.",
        purpose: "Helps understand trading hours, settlement currency, and expected liquidity, important for intraday orders or market open/close.",
        example: "An ETF listed on NASDAQ follows US trading hours and holidays; one listed on Borsa Italiana follows Italian/European hours and holidays.",
      },
    },
  },
};

const pct = (v) =>
  v == null || !Number.isFinite(Number(v))
    ? "-"
    : `${Number(v) >= 0 ? "+" : ""}${Number(v).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

const cls = (v) =>
  v == null ? "muted" : Number(v) > 0 ? "positive" : Number(v) < 0 ? "negative" : "muted";

const fmt = (v, digits = 2) =>
  v == null || !Number.isFinite(Number(v)) ? "-" : Number(v).toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const formatAum = (v, currency) => {
  if (v == null) return "-";
  const n = Number(v);
  const x = Math.abs(n);
  const s =
    x >= 1e12
      ? `${fmt(n / 1e12)} T`
      : x >= 1e9
      ? `${fmt(n / 1e9)} Mld`
      : x >= 1e6
      ? `${fmt(n / 1e6, 1)} M`
      : n.toLocaleString("it-IT");
  return `${s}${currency ? ` ${currency}` : ""}`;
};

const formatPrice = (value, currency) =>
  value == null || !Number.isFinite(Number(value))
    ? "-"
    : currency && /^[A-Z]{3}$/.test(currency)
      ? new Intl.NumberFormat("it-IT", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: Math.abs(Number(value)) < 1 ? 4 : 2 }).format(Number(value))
      : `${Number(value).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(Number(value)) < 1 ? 4 : 2 })}${currency ? ` ${currency}` : ""}`;

function trendTone(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "positive") return "strong";
  if (normalized === "neutral" || normalized === "unavailable") return "neutral";
  return "weak";
}

function localizedTrendLabel(value, t) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "positive") return t.trendStrong;
  if (normalized === "neutral") return t.trendNeutral;
  if (normalized === "weak") return t.trendWeak;
  return t.trendUnavailable;
}

function tooltip(title, body) {
  return `${title}: ${body}`;
}

// Yahoo's exchange suffix must map to TradingView's own exchange prefix, otherwise the
// bare ticker (e.g. "CSSPX") can collide with an unrelated US-listed symbol on TradingView.
const TRADINGVIEW_EXCHANGE_BY_SUFFIX = {
  DE: "XETR",
  L: "LSE",
  MI: "MIL",
  PA: "EURONEXT",
  AS: "EURONEXT",
};

function tradingViewSymbol(ticker) {
  const raw = String(ticker || "").trim().toUpperCase();
  const [base, suffix] = raw.split(".");
  const exchange = suffix ? TRADINGVIEW_EXCHANGE_BY_SUFFIX[suffix] : null;
  return exchange ? `${exchange}-${base}` : base;
}

function tradingViewUrl(ticker) {
  return `https://www.tradingview.com/symbols/${encodeURIComponent(tradingViewSymbol(ticker))}/`;
}

function readCookieJson(name) {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

function writeCookieJson(name, value) {
  if (typeof document === "undefined") return;
  const encoded = encodeURIComponent(JSON.stringify(value));
  document.cookie = `${name}=${encoded}; path=/; max-age=31536000; samesite=lax`;
}

function deleteCookie(name) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
}

function normalizeColumnFilters(savedFilters, legacy = false) {
  if (!savedFilters || typeof savedFilters !== "object" || Array.isArray(savedFilters)) return {};
  return Object.fromEntries(Object.entries(savedFilters).filter(([key, value]) => {
    if (!ALL_COLUMN_KEYS.includes(key)) return false;
    if (legacy && (key === "trend" || key === "score")) return false;
    if (NUMERIC_COLUMN_KEYS.has(key)) {
      return value && typeof value === "object" && !Array.isArray(value) &&
        (typeof value.min === "string" || typeof value.max === "string");
    }
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }));
}

export default function Home() {
  const [lang, setLang] = useState("it");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [error, setError] = useState("");
  const [sort, setSort] = useState({ key: "score", dir: -1 });
  const [viewMode, setViewMode] = useState("simple");
  const [assetGroup, setAssetGroup] = useState("equity");
  const [instrumentModal, setInstrumentModal] = useState(null);
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(50);
  const [visibleColumns, setVisibleColumns] = useState(ALL_COLUMN_KEYS);
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState("");
  const [excluded, setExcluded] = useState([]);
  const [excludeLeveraged, setExcludeLeveraged] = useState(false);
  const [minAum, setMinAum] = useState("");
  const [maxTer, setMaxTer] = useState("");
  const [missing, setMissing] = useState("include");
  const [lastBatchAt, setLastBatchAt] = useState(null);
  const [quoteCacheError, setQuoteCacheError] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [flowPeriod, setFlowPeriod] = useState("monthReturn");
  const [openHeaderKey, setOpenHeaderKey] = useState(null);
  const [columnFilters, setColumnFilters] = useState({});
  const deferredSearch = useDeferredValue(search);
  const deferredColumnFilters = useDeferredValue(columnFilters);
  const [openFilterKey, setOpenFilterKey] = useState(null);
  const [filterMigrationNotice, setFilterMigrationNotice] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [cookieConsent, setCookieConsent] = useState(null);
  const [statusModal, setStatusModal] = useState(null);
  const [analysisModal, setAnalysisModal] = useState(null);
  const [tourStep, setTourStep] = useState(null);
  const [watchlist, setWatchlist] = useState([]);
  const [watchlistStorageError, setWatchlistStorageError] = useState("");
  const [watchlistStorageReady, setWatchlistStorageReady] = useState(false);
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [profile, setProfile] = useState({ mode: "long", selectedMetrics: PROFILE_METRICS.long });
  const [profileOpen, setProfileOpen] = useState(false);
  const [simulations, setSimulations] = useState([]);
  const [simulationsOpen, setSimulationsOpen] = useState(false);
  const [portfolioToolsOpen, setPortfolioToolsOpen] = useState(false);
  const [purchaseDraft, setPurchaseDraft] = useState(null);
  const [guideView, setGuideView] = useState("guide");
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);
  const abortRef = useRef(null);

  const t = useMemo(() => ({
    ...I18N[lang],
    trendStrong: lang === "it" ? "Trend positivo" : "Positive trend",
    trendNeutral: lang === "it" ? "Neutro" : "Neutral",
    trendWeak: lang === "it" ? "Debole" : "Weak",
    trendUnavailable: lang === "it" ? "Non disponibile" : "Unavailable",
    filterInfoLabel: lang === "it" ? "Informazioni colonna" : "Column information",
    columns: {
      ...I18N[lang].columns,
      category: lang === "it" ? "Cosa contiene" : "Exposure",
      trend: lang === "it" ? "Andamento" : "Trend",
      score: lang === "it" ? "Forza del trend" : "Trend strength",
      ter: lang === "it" ? "Costo annuo" : "Annual cost",
      netAssets: lang === "it" ? "Dimensione del fondo" : "Fund size",
      rvol: lang === "it" ? "Scambi rispetto al solito" : "Trading vs usual",
      drawdownFromAth: lang === "it" ? "Distanza dal massimo storico" : "Distance from all-time high",
      maxDrawdown52w: lang === "it" ? "Calo peggiore in un anno" : "Worst one-year decline",
      distanceSma200: lang === "it" ? "Distanza dalla media a 200 sedute" : "Distance from 200-session average",
      volatility20d: lang === "it" ? "Oscillazioni" : "Volatility",
      year1Return: lang === "it" ? "1 anno" : "1 year",
    },
    columnHelp: {
      ...I18N[lang].columnHelp,
      score: lang === "it" ? "Quota delle tre medie a 20, 50 e 200 sedute sotto il prezzo; non è una previsione." : "Share of the 20-, 50- and 200-session averages below the price; not a prediction.",
      trend: lang === "it" ? "Descrive la posizione del prezzo rispetto alle tre medie." : "Describes price relative to the three averages.",
    },
  }), [lang]);
  const groupLabels = lang === "it"
    ? { equity: "Azioni", bonds: "Obbligazioni", gold: "Oro fisico", cash: "Liquidità e titoli brevissimi", currency: "Valute", other: "Altro / non classificato" }
    : { equity: "Equities", bonds: "Bonds", gold: "Physical gold", cash: "Cash and very short bonds", currency: "Currencies", other: "Other / unclassified" };

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("ui-lang") : null;
    if (saved === "it" || saved === "en") setLang(saved);

    const savedConsent = typeof window !== "undefined" ? localStorage.getItem(COOKIE_CONSENT_KEY) : null;
    if (savedConsent === "accepted" || savedConsent === "rejected") {
      setCookieConsent(savedConsent);
    }

    if (savedConsent === "accepted") {
      const savedColumns = readCookieJson(COOKIE_VISIBLE_COLUMNS);
      if (Array.isArray(savedColumns)) {
        const merged = mergeVisibleColumns(savedColumns, ["name"], ALL_COLUMN_KEYS);
        if (merged.length) setVisibleColumns(merged);
      }

      const savedSort = readCookieJson(COOKIE_SORT);
      if (
        savedSort &&
        typeof savedSort === "object" &&
        ALL_COLUMN_KEYS.includes(savedSort.key) &&
        (savedSort.dir === 1 || savedSort.dir === -1)
      ) {
        setSort({ key: savedSort.key, dir: savedSort.dir });
      }
    }

    try {
      const savedLocalWatchlist = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      const savedWatchlist = savedLocalWatchlist == null ? readCookieJson(COOKIE_WATCHLIST) : JSON.parse(savedLocalWatchlist);
      if (savedWatchlist != null && (!Array.isArray(savedWatchlist) || savedWatchlist.some((ticker) => typeof ticker !== "string"))) throw new Error("Invalid watchlist");
      if (savedWatchlist) setWatchlist([...new Set(savedWatchlist)]);
      setWatchlistStorageReady(true);
    } catch {
      setWatchlistStorageError("read");
    }
    setProfile(normalizeProfile(readCookieJson(COOKIE_INVESTMENT_PROFILE)));
    const savedColumnFilters = readCookieJson(COOKIE_COLUMN_FILTERS);
    const legacyFilters = savedColumnFilters == null ? readCookieJson(LEGACY_COLUMN_FILTERS) : null;
    setColumnFilters(normalizeColumnFilters(savedColumnFilters ?? legacyFilters, savedColumnFilters == null));
    if (legacyFilters && ["score", "trend", "status"].some((key) => Object.hasOwn(legacyFilters, key))) setFilterMigrationNotice(true);
    try {
      const savedSimulations = JSON.parse(localStorage.getItem(SIMULATIONS_STORAGE_KEY) || "[]");
      if (Array.isArray(savedSimulations)) setSimulations(savedSimulations.filter((item) => item?.ticker && item?.snapshot));
    } catch {
      localStorage.removeItem(SIMULATIONS_STORAGE_KEY);
    }
    setPreferencesHydrated(true);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem("ui-lang", lang);
    if (typeof document !== "undefined") document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (cookieConsent !== "accepted") return;
    writeCookieJson(COOKIE_VISIBLE_COLUMNS, visibleColumns);
  }, [visibleColumns, cookieConsent]);

  useEffect(() => {
    if (cookieConsent !== "accepted") return;
    writeCookieJson(COOKIE_SORT, sort);
  }, [sort, cookieConsent]);

  useEffect(() => {
    if (!preferencesHydrated || !watchlistStorageReady) return;
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
      setWatchlistStorageError("");
    } catch {
      setWatchlistStorageError("write");
    }
  }, [watchlist, preferencesHydrated, watchlistStorageReady]);

  useEffect(() => {
    if (!preferencesHydrated) return;
    writeCookieJson(COOKIE_INVESTMENT_PROFILE, profile);
  }, [profile, preferencesHydrated]);

  useEffect(() => {
    if (!preferencesHydrated) return;
    writeCookieJson(COOKIE_COLUMN_FILTERS, columnFilters);
  }, [columnFilters, preferencesHydrated]);

  useEffect(() => {
    if (!preferencesHydrated) return;
    localStorage.setItem(SIMULATIONS_STORAGE_KEY, JSON.stringify(simulations));
  }, [simulations, preferencesHydrated]);

  useEffect(() => {
    function closeTooltipOnOutsideClick(event) {
      if (!event.target?.closest?.(".columnHead, .filterPanel, .headerTooltip")) {
        setOpenHeaderKey(null);
        setOpenFilterKey(null);
      }
    }
    document.addEventListener("mousedown", closeTooltipOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeTooltipOnOutsideClick);
  }, []);

  async function loadAll(force = false) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRows([]);
    setTotal(ALL_FAMOUS_ETF_TICKERS.length);
    setLoaded(0);
    setLoading(true);
    setError("");
    setLastBatchAt(null);
    setQuoteCacheError(false);

    try {
      const tickers = ALL_FAMOUS_ETF_TICKERS;
      let cached = new Map();
      try {
        if (force) clearCachedQuotes(localStorage, tickers);
        else cached = readCachedQuotes(localStorage, tickers);
      } catch {
        setQuoteCacheError(true);
      }
      const showRows = () => {
        const ordered = tickers.flatMap((ticker) => cached.has(ticker) ? [cached.get(ticker)] : []);
        setRows(ordered);
        setLoaded(ordered.length);
      };
      showRows();
      const missing = tickers.filter((ticker) => !cached.has(ticker));
      for (let index = 0; index < missing.length; index += PAGE_SIZE) {
        const batch = missing.slice(index, index + PAGE_SIZE);
        const query = new URLSearchParams({ tickers: batch.join(",") });
        if (force) query.set("refresh", "1");
        const r = await fetch(`/api/etfs?${query}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!r.ok) throw new Error(`API ETF ${r.status}`);
        const out = await r.json();
        if (!Array.isArray(out.data) || out.data.length !== batch.length ||
            batch.some((ticker) => !out.data.some((row) => row?.ticker === ticker))) throw new Error("Risposta ETF incompleta");
        if (controller.signal.aborted) return;
        setLastBatchAt(out.generatedAt || null);
        for (const row of out.data) cached.set(row.ticker, row);
        try {
          saveCachedQuotes(localStorage, out.data);
        } catch {
          setQuoteCacheError(true);
        }
        showRows();
      }
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message || String(e));
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }

  async function retryData() {
    const tickers = rows.filter((row) => !row.ok || row.priceQuality?.status === "invalid" || row.missingAdjusted > 0).map((row) => row.ticker);
    if (!tickers.length) return;
    setRetrying(true);
    setError("");
    try {
      for (let index = 0; index < tickers.length; index += 50) {
        const symbols = tickers.slice(index, index + 50);
        const response = await fetch(`/api/etfs?tickers=${encodeURIComponent(symbols.join(","))}&refresh=1`, { cache: "no-store" });
        if (!response.ok) throw new Error(`API ETF ${response.status}`);
        const result = await response.json();
        if (!Array.isArray(result.data) || result.data.length !== symbols.length) throw new Error(lang === "it" ? "Risposta incompleta" : "Incomplete response");
        const updates = new Map(result.data.map((row) => [row.ticker, row]));
        if (symbols.some((ticker) => !updates.has(ticker))) throw new Error(lang === "it" ? "Ticker mancanti nella risposta" : "Tickers missing from response");
        try {
          saveCachedQuotes(localStorage, result.data);
        } catch {
          setQuoteCacheError(true);
        }
        setRows((current) => current.map((row) => updates.get(row.ticker) || row));
        setLastBatchAt(result.generatedAt || null);
      }
    } catch (error) {
      setError(`${lang === "it" ? "Nuovo tentativo non riuscito" : "Retry failed"}: ${error.message}`);
    } finally {
      setRetrying(false);
    }
  }

  useEffect(() => {
    loadAll(false);
    return () => abortRef.current?.abort();
  }, []);

  const categories = useMemo(() => [...new Set(rows.flatMap((r) => r.categories || []))].sort((a, b) => categoryLabel(a, lang).localeCompare(categoryLabel(b, lang), lang)), [rows, lang]);

  const availableRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const min = minAum === "" ? null : Number(minAum) * 1e6;
    const mt = maxTer === "" ? null : Number(maxTer);
    const ex = new Set(excluded);

    return rows.map((row) => {
      const trend = trendStrength(row);
      return { ...row, score: trend.score, trend: trend.label };
    }).filter((x) => {
      if (!x.ok) return false;
      if (screenerGroup(x) !== assetGroup) return false;
      if (
        q &&
        !x.ticker.toLowerCase().includes(q) &&
        !(x.name || "").toLowerCase().includes(q) &&
        !(x.categories || []).some((c) => c.toLowerCase().includes(q) || categoryLabel(c, lang).toLowerCase().includes(q))
      ) {
        return false;
      }
      if (only && !(x.categories || []).includes(only)) return false;
      if (watchlistOnly && !watchlist.includes(x.ticker)) return false;
      if (excludeLeveraged && isKnownLeveraged(x)) return false;
      if ((x.categories || []).some((c) => ex.has(c))) return false;
      if (min != null && (x.netAssets == null ? missing !== "include" : x.netAssets < min)) return false;
      if (mt != null && (x.ter == null ? missing !== "include" : x.ter > mt)) return false;
      if (missing === "exclude" && (x.netAssets == null || x.ter == null)) return false;
      return true;
    });
  }, [rows, assetGroup, deferredSearch, only, excluded, excludeLeveraged, minAum, maxTer, missing, lang, watchlistOnly, watchlist]);

  const columnOptionsMap = useMemo(() => {
    const map = {};
    for (const key of CATEGORICAL_COLUMN_KEYS) {
      const values = columnFilterOptions(availableRows, deferredColumnFilters, key);
      map[key] = values.sort((a, b) => String(key === "category" ? categoryLabel(a, lang) : a).localeCompare(String(key === "category" ? categoryLabel(b, lang) : b), lang));
    }
    return map;
  }, [availableRows, deferredColumnFilters, lang]);

  const filtered = useMemo(() => {
    const data = availableRows.filter((row) => Object.entries(deferredColumnFilters)
      .every(([key, value]) => columnPassesFilter(key, value, row)));

    data.sort((a, b) => {
      const { key, dir } = sort;
      if (key === "trend") {
        if (a.score == null || b.score == null) return a.score == null ? (b.score == null ? 0 : 1) : -1;
        return (a.score - b.score) * dir;
      }
      const stringValue = (row) => {
        if (key === "category") return (row.categories || []).map((category) => categoryLabel(category, lang)).join(", ");
        if (key === "borsa") return String(row.exchange || "");
        return String(row[key] || "");
      };
      if (["ticker", "name", "category", "currency", "trend", "borsa"].includes(key)) {
        return stringValue(a).localeCompare(stringValue(b)) * dir;
      }
      const numericValue = (row) => getColumnNumericValue(key, row);
      const av = numericValue(a);
      const bv = numericValue(b);
      if (av == null || bv == null) return av == null ? (bv == null ? 0 : 1) : -1;
      return (av - bv) * dir;
    });

    return groupListings(data);
  }, [availableRows, sort, deferredColumnFilters, lang]);

  const capitalFlow = useMemo(() => {
    const availableRows = rows.filter((row) => row.ok);
    const makeItem = (row) => ({
      ticker: row.ticker,
      name: row.name || row.ticker,
      category: row.categories?.[0] || "-",
      rvol: row.relativeVolume,
      dailyReturn: row.dailyReturn,
      threeDayReturn: row.threeDayReturn,
      weekReturn: row.weekReturn,
      monthReturn: row.monthReturn,
    });
    const rankings = Object.fromEntries(FLOW_PERIODS.map(({ key }) => {
      const ranked = availableRows
        .filter((row) => Number.isFinite(row[key]))
        .sort((a, b) => Number(b[key]) - Number(a[key]));
      return [key, {
        inflow: ranked.slice(0, CAPITAL_FLOW_LIMIT).map(makeItem),
        outflow: ranked.slice(-CAPITAL_FLOW_LIMIT).reverse().map(makeItem),
      }];
    }));

    const categoryMap = new Map();
    for (const row of availableRows.filter((item) => Number.isFinite(item[flowPeriod]))) {
      for (const category of row.categories || ["Altri"]) {
        const current = categoryMap.get(category) || [];
        current.push(row);
        categoryMap.set(category, current);
      }
    }
    const categoryDemand = [...categoryMap.entries()]
      .map(([category, items]) => ({
        category,
        count: items.length,
        value: items.reduce((sum, item) => sum + Number(item[flowPeriod] || 0), 0) / items.length,
        rvol: items.some((item) => Number.isFinite(item.relativeVolume)) ? items.filter((item) => Number.isFinite(item.relativeVolume)).reduce((sum, item) => sum + item.relativeVolume, 0) / items.filter((item) => Number.isFinite(item.relativeVolume)).length : null,
      }))
      .sort((a, b) => b.value - a.value);

    return {
      rankings,
      categoryDemand: categoryDemand.slice(0, CAPITAL_FLOW_LIMIT),
    };
  }, [rows, flowPeriod]);

  useEffect(() => {
    setTablePage(1);
  }, [filtered, tablePageSize]);

  const visibleSet = useMemo(() => new Set(visibleColumns), [visibleColumns]);
  const orderedVisibleColumns = useMemo(
    () => viewMode === "simple" ? DEFAULT_VISIBLE_COLUMNS : ALL_COLUMN_KEYS.filter((key) => visibleSet.has(key)),
    [visibleSet, viewMode]
  );
  const { currentPage, pageCount, rows: pageRows } = useScreenerTable(filtered, orderedVisibleColumns, tablePage, tablePageSize);

  function doSort(key) {
    setSort((s) => (
      s.key === key
        ? { key, dir: -s.dir }
        : { key, dir: ["ticker", "name", "category", "currency", "trend", "borsa"].includes(key) ? 1 : -1 }
    ));
  }

  function toggleColumn(key) {
    if (key === "name") return;
    setVisibleColumns((prev) => {
      if (prev.includes(key)) {
        const next = prev.filter((item) => item !== key);
        return next.length ? next : prev;
      }
      return [...prev, key];
    });
  }

  function applyEssentialColumns() {
    setViewMode("simple");
  }

  function applyAllColumns() {
    setViewMode("expert");
  }

  function onCookieConsent(choice) {
    if (typeof window !== "undefined") {
      localStorage.setItem(COOKIE_CONSENT_KEY, choice);
    }
    setCookieConsent(choice);
    if (choice === "accepted") return;
    deleteCookie(COOKIE_VISIBLE_COLUMNS);
    deleteCookie(COOKIE_SORT);
  }

  function toggleWatchlist(ticker) {
    setWatchlist((current) => current.includes(ticker) ? current.filter((item) => item !== ticker) : [...current, ticker]);
  }

  function startPurchase(row, rowState) {
    setPurchaseDraft({ row, rowState, quantity: "1", price: row.price == null ? "" : String(row.price) });
  }

  function savePurchase() {
    if (!purchaseDraft) return;
    const quantity = Number(purchaseDraft.quantity);
    const purchasePrice = Number(purchaseDraft.price);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(purchasePrice) || purchasePrice <= 0) return;
    const { row, rowState } = purchaseDraft;
    setSimulations((current) => [...current, {
      id: `${row.ticker}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ticker: row.ticker,
      name: row.name || row.ticker,
      currency: row.currency || null,
      quantity,
      purchasePrice,
      purchasedAt: new Date().toISOString(),
      snapshot: { ...row, trendLabel: rowState.trendLabel, profileStatus: rowState.profileStatus },
    }]);
    setPurchaseDraft(null);
    setSimulationsOpen(true);
  }

  function clearFilters() {
    setSearch("");
    setOnly("");
    setExcluded([]);
    setExcludeLeveraged(false);
    setMinAum("");
    setMaxTer("");
    setMissing("include");
    setColumnFilters({});
    setWatchlistOnly(false);
  }

  function applyScreeningPreset(value) {
    clearFilters();
    if (value === "pac") {
      setMaxTer("0.25");
      setMinAum("500");
      setMissing("exclude");
      setExcludeLeveraged(true);
    } else if (value === "defensive") {
      setColumnFilters({ volatility20d: { min: "", max: "15" } });
      setExcludeLeveraged(true);
    } else if (value === "tactical") {
      setColumnFilters({ rsi14: { min: "", max: "30" } });
    } else if (value === "dividend") {
      setOnly("dividendValue");
    }
  }

  function renderCell(key, row, rowState) {
    const { trendLabel, rsi, score, profileStatus } = rowState;

    if (key === "ticker") {
      return (
        <td className="tickerCell">
          <div className="tickerCellInner">
            <Link className="tickerButton" href={`/future-seasonality?ticker=${encodeURIComponent(row.ticker)}`}>{row.ticker}</Link>
            <div className="tickerActions">
              <button
                type="button"
                className={`watchlistButton ${watchlist.includes(row.ticker) ? "active" : ""}`}
                onClick={() => toggleWatchlist(row.ticker)}
                title={watchlist.includes(row.ticker) ? "Rimuovi dalla watchlist" : "Aggiungi alla watchlist"}
                aria-label={watchlist.includes(row.ticker) ? "Rimuovi dalla watchlist" : "Aggiungi alla watchlist"}
              >
                {watchlist.includes(row.ticker) ? "★" : "☆"}
              </button>
              <a
                className="chartLink"
                href={tradingViewUrl(row.ticker)}
                target="_blank"
                rel="noreferrer"
                title={t.chartLinkTitle}
                aria-label={t.chartLinkTitle}
                onClick={(e) => e.stopPropagation()}
              >
                <svg className="chartIcon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M1.5 14.5h13M3 12.5V8m3.2 4.5V5m3.2 7.5V3m3.1 9.5V6.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
              <button type="button" className="button small" onClick={() => startPurchase(row, rowState)}>{lang === "it" ? "Simula" : "Simulate"}</button>
            </div>
          </div>
        </td>
      );
    }
    if (key === "name") return <td className="name screenerSticky">
      <button type="button" className="fundDetailButton" onClick={() => setInstrumentModal(row)}>{row.name || row.ticker}</button>
      <small>{row.listings?.length > 1 ? row.listings.map((item) => item.ticker).join(" / ") : `${row.ticker}${row.exchange ? ` · ${row.exchange}` : ""}`}</small>
      {(row.priceQuality?.status === "invalid" || row.missingAdjusted > 0) && <small className="error">{lang === "it" ? "Verifica qualità dati" : "Check data quality"}</small>}
    </td>;
    if (key === "category") {
      if (viewMode === "simple") return <td>{["SMEA.MI", "EUNK.DE"].includes(row.ticker) ? (lang === "it" ? "Azioni europee" : "European equities") : groupLabels[screenerGroup(row)]}<small className="screenerSubtext">{(row.categories || []).filter((category) => !["europeUCITS", "extendedEuropeUCITS", "liquidGlobalEtfs", "requestedEtfs", "requestedEtfs2", "extendedOther"].includes(category)).slice(0, 1).map((category) => categoryLabel(category, lang))}</small></td>;
      const labels = (row.categories || []).map((category) => categoryLabel(category, lang)).join(", ");
      return <td className="categoryCell" title={labels}>{labels || "-"}</td>;
    }
    if (key === "ter") return <td>{row.ter == null ? "-" : <>{fmt(row.ter)}%{viewMode === "simple" && <small className="screenerSubtext">{formatPrice(row.ter * 100, "EUR")} {lang === "it" ? "ogni 10.000 € / anno" : "per €10,000 / year"}</small>}</>}</td>;
    if (key === "currency") return <td>{row.currency || "-"}</td>;
    if (key === "insights") {
      const signals = screeningInsights(row, lang);
      return <td className="insightsCell">
        <div>{lang === "it" ? "Ordine" : "Sorted by"}: {t.columns[sort.key] || sort.key}</div>
        <div>{t.columns.score} {fmt(row.score, 0)} · SMA20 {pct(row.distanceSma20)} · RVOL {row.relativeVolume == null ? "-" : `${fmt(row.relativeVolume, 1)}x`}</div>
        {signals.map((signal) => <details key={signal.label} className="insightBadge"><summary title={signal.reason}>{signal.label}</summary><span>{signal.reason}</span></details>)}
      </td>;
    }
    if (key === "trend") {
      return (
        <td className="col-trend" title={t.columnHelp.trend}>
          <button type="button" className={`trendBadge ${trendTone(row.trend)}`} onClick={() => setAnalysisModal({ type: "trend", row, trendLabel })}>{trendLabel}</button>
        </td>
      );
    }
    if (key === "status") {
      const statusKey = profileStatus.status;
      return (
        <td className="col-status">
          <button
            type="button"
            className={`statusBadge ${statusTone(statusKey)}`}
            onClick={() => setStatusModal({ ticker: row.ticker, name: row.name, statusKey, points: profileStatus.score, reasons: profileStatus.reasons, profileMode: profileStatus.mode, selectedMetrics: profileStatus.selectedMetrics, row, smaCross: row.smaCross })}
          >
            {t.statusLabels[statusKey] || statusKey}
          </button>
        </td>
      );
    }
    if (key === "rsi14") return <td className={rsi === "-" ? "muted" : row.rsi14 > 70 ? "positive" : row.rsi14 < 35 ? "negative" : "muted"} title={tooltip(t.tooltip.rsi14, t.tooltipBody.rsi14)}>{rsi}</td>;
    if (key === "positive10") return <td title={tooltip(t.tooltip.positive, t.tooltipBody.positive)}>{row.positive10 != null ? `${row.positive10}/10` : "-"}</td>;
    if (key === "positive20") return <td title={tooltip(t.tooltip.positive, t.tooltipBody.positive)}>{row.positive20 != null ? `${row.positive20}/20` : "-"}</td>;
    if (key === "streak") return <td title={tooltip(t.tooltip.streak, t.tooltipBody.streak)}>{row.streak != null ? `${row.streak}/20` : "-"}</td>;
    if (key === "distanceSma20") return <td className={cls(row.distanceSma20)} title={tooltip(t.tooltip.distSma20, t.tooltipBody.distSma20)}>{row.distanceSma20 == null ? "-" : `${fmt(row.distanceSma20, 1)}%`}</td>;
    if (key === "distanceSma200") return <td className={cls(row.distanceSma200)} title="Distanza percentuale del prezzo dalla SMA a 200 sedute.">{row.distanceSma200 == null ? "-" : `${fmt(row.distanceSma200, 1)}%`}</td>;
    if (key === "smaCross") return <td title="Regime SMA50/SMA200 e ultimo incrocio."><span className={`trendBadge ${row.smaCross?.regime === "golden" ? "strong" : "weak"}`}>{row.smaCross ? `${row.smaCross.regime === "golden" ? "Golden" : "Death"}${row.smaCross.isRecent ? " *" : ""}` : "-"}</span></td>;
    if (key === "rvol") return <td title={tooltip(t.tooltip.rvol, t.tooltipBody.rvol)}>{row.relativeVolume == null ? "-" : `${fmt(row.relativeVolume, 1)}x`}</td>;
    if (key === "volatility20d") return <td title={lang === "it" ? "Volatilità annualizzata delle ultime 20 sedute; fasce indicative." : "Annualized volatility over the last 20 sessions; illustrative bands."}>{row.volatility20d == null ? "-" : viewMode === "simple" ? <>{row.volatility20d < 10 ? (lang === "it" ? "Basse" : "Low") : row.volatility20d < 20 ? (lang === "it" ? "Medie" : "Medium") : (lang === "it" ? "Alte" : "High")}<small className="screenerSubtext">{fmt(row.volatility20d, 1)}% · 20 {lang === "it" ? "sedute" : "sessions"}</small></> : `${fmt(row.volatility20d, 1)}%`}</td>;
    if (key === "drawdownFromAth") return <td className={cls(row.drawdownFromAth)} title="Distanza percentuale dal massimo storico disponibile.">{row.drawdownFromAth == null ? "-" : `${fmt(row.drawdownFromAth, 1)}%`}</td>;
    if (key === "range52wPosition") return <td title="Posizione corrente tra minimo e massimo delle ultime 52 settimane.">{row.range52wPosition == null ? "-" : `${fmt(row.range52wPosition, 1)}%`}</td>;
    if (key === "distance52wHigh") return <td className={cls(row.distance52wHigh)} title={tooltip(t.tooltip.high52, t.tooltipBody.high52)}>{row.distance52wHigh == null ? "-" : `${fmt(row.distance52wHigh, 1)}%`}</td>;
    if (key === "maxDrawdown52w") return <td className={cls(row.maxDrawdown52w)} title={tooltip(t.tooltip.maxDd, t.tooltipBody.maxDd)}>{row.maxDrawdown52w == null ? "-" : `${fmt(row.maxDrawdown52w, 1)}%`}</td>;
    if (key === "netAssets") return <td className="mutedCell" title={tooltip(t.tooltip.aum, t.tooltipBody.aum)}>{row.netAssets == null ? "-" : formatAum(row.netAssets)}</td>;
    if (key === "score") {
      return (
        <td className="col-score" title={t.columnHelp.score}>
          <button type="button" className={`scoreBadge ${scoreTone(row.score)}`} onClick={() => setAnalysisModal({ type: "score", row, score })}>{score}</button>
        </td>
      );
    }
    if (key === "price") return <td title={t.columnHelp.price}>{formatPrice(row.price, row.currency)}</td>;
    if (key === "dailyReturn") return <td className={cls(row.dailyReturn)} title={tooltip(t.tooltip.d1, t.tooltipBody.d1)}>{pct(row.dailyReturn)}</td>;
    if (key === "threeDayReturn") return <td className={cls(row.threeDayReturn)} title={tooltip(t.tooltip.d3, t.tooltipBody.d3)}>{pct(row.threeDayReturn)}</td>;
    if (key === "weekReturn") return <td className={cls(row.weekReturn)} title={tooltip(t.tooltip.w1, t.tooltipBody.w1)}>{pct(row.weekReturn)}</td>;
    if (key === "monthReturn") return <td className={cls(row.monthReturn)} title={tooltip(t.tooltip.m1, t.tooltipBody.m1)}>{pct(row.monthReturn)}</td>;
    if (key === "year1Return") return <td className={cls(row.year1Return)}>{pct(row.year1Return)}</td>;
    if (key === "year3Return") return <td className={cls(row.year3Return)}>{pct(row.year3Return)}</td>;
    if (key === "year5Return") return <td className={cls(row.year5Return)}>{pct(row.year5Return)}</td>;
    if (key === "year10Return") return <td className={cls(row.year10Return)}>{pct(row.year10Return)}</td>;
    if (key === "borsa") return <td>{row.exchange || "-"}</td>;
    return <td>-</td>;
  }

  const statusText = `${t.statusLoaded(loaded, total, filtered.length)}${loading ? ` · ${t.statusLoading}` : ""}`;
  const selectedFlow = capitalFlow.rankings[flowPeriod] || { inflow: [], outflow: [] };

  const tableBody = useMemo(() => (
    <tbody>
      {pageRows.map((tableRow) => {
        const x = tableRow.original;
        const trendLabel = localizedTrendLabel(x.trend || "-", t);
        const rsi = x.rsi14 == null ? "-" : fmt(x.rsi14, 0);
        const score = x.score ?? "-";
        const rowState = { trendLabel, rsi, score };
        return (
          <tr key={x.ticker} onClick={(event) => { if (!event.target.closest("button, a, input, select, summary")) setInstrumentModal(x); }}>
            {orderedVisibleColumns.map((key) => <Fragment key={`${x.ticker}-${key}`}>{renderCell(key, x, rowState)}</Fragment>)}
          </tr>
        );
      })}
      {!filtered.length && (
        <tr><td colSpan={Math.max(orderedVisibleColumns.length, 1)} className="loadingBox">{loading ? (lang === "it" ? "Nessun risultato tra gli strumenti già caricati; caricamento in corso." : "No results among loaded instruments yet; loading continues.") : t.noResults}</td></tr>
      )}
    </tbody>
  ), [pageRows, filtered.length, orderedVisibleColumns, t, watchlist, loading, viewMode, lang]);

  return (
    <main className="page">
      <header className="topBar">
        <div>
          <h1 className="title">{t.pageTitle}</h1>
          <div className="subtitle">{t.pageSubtitle}</div>
        </div>
        <div className="topTools">
          <div className="langSwitch" aria-label="Language switcher">
            <button
              type="button"
              className={`langButton ${lang === "it" ? "active" : ""}`}
              onClick={() => setLang("it")}
              title={t.langItalian}
            >
              🇮🇹 IT
            </button>
            <button
              type="button"
              className={`langButton ${lang === "en" ? "active" : ""}`}
              onClick={() => setLang("en")}
              title={t.langEnglish}
            >
              🇬🇧 EN
            </button>
          </div>
          <a
            className="iconButton"
            href="https://github.com/saxsalvo/etfscreener.git"
            target="_blank"
            rel="noreferrer"
            title={t.githubTitle}
            aria-label={t.githubTitle}
          >
            <svg className="githubIcon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 .2a8 8 0 0 0-2.53 15.59c.4.08.55-.17.55-.38l-.01-1.35c-2.24.48-2.71-1.08-2.71-1.08-.36-.93-.9-1.17-.9-1.17-.74-.5.06-.5.06-.5.82.06 1.25.84 1.25.84.72 1.24 1.89.88 2.35.67.08-.53.28-.89.5-1.1-1.78-.2-3.64-.9-3.64-4.02 0-.89.32-1.62.84-2.19-.08-.21-.36-1.02.08-2.13 0 0 .69-.22 2.26.84A7.8 7.8 0 0 1 8 4.19c.7 0 1.41.1 2.07.3 1.57-1.07 2.26-.84 2.26-.84.45 1.11.17 1.92.09 2.13.53.57.84 1.3.84 2.19 0 3.13-1.87 3.82-3.65 4.02.29.25.54.73.54 1.48l-.01 2.2c0 .21.15.46.55.38A8 8 0 0 0 8 .2Z" fill="currentColor"/>
            </svg>
          </a>
        </div>
      </header>

      <Navigation lang={lang} active="screener" />
      <p className="hint">{lang === "it" ? "Le analisi usano lo storico archiviato, che può non essere aggiornato. Controlla la seduta e lo snapshot nei dettagli; aggiorna esplicitamente i prezzi per ottenere dati più recenti." : "Analyses use archived history, which may be stale. Check the session and snapshot in the details; explicitly refresh prices for newer data."}</p>

      <details className="seasonOverview">
        <summary>{lang === "it" ? "Da dove iniziare?" : "Where should I start?"}</summary>
        <p>{lang === "it" ? "Scegli un percorso: impara i concetti, confronta i dati disponibili o esplora il tuo portafoglio. Nessun percorso suggerisce cosa acquistare." : "Choose a path: learn the concepts, compare available data, or explore your portfolio. None suggests what to buy."}</p>
        <div className="actions"><Link className="button" href="/education">{lang === "it" ? "1. Imparare" : "1. Learn"}</Link><button type="button" className="button" onClick={() => setPortfolioToolsOpen(true)}>{lang === "it" ? "2. Confrontare" : "2. Compare"}</button><Link className="button" href="/portfolio">{lang === "it" ? "3. Portafoglio" : "3. Portfolio"}</Link></div>
      </details>

      <Card as="section" className="screenerSearch">
        <h2>{lang === "it" ? "Cosa cerchi?" : "What are you looking for?"}</h2>
        <div className="actions" role="group" aria-label={lang === "it" ? "Gruppo di strumenti" : "Instrument group"}>
          {Object.entries(groupLabels).map(([key, label]) => <button key={key} type="button" className={`button ${assetGroup === key ? "primary" : ""}`} aria-pressed={assetGroup === key} onClick={() => setAssetGroup(key)}>{label}</button>)}
        </div>
        <p className="hint">{lang === "it" ? "Classificazione indicativa e incompleta: gli strumenti non riconosciuti sono in Altro. Le classifiche sono separate per evitare confronti impropri." : "Indicative and incomplete classification: unrecognized instruments are in Other. Rankings are separate to avoid misleading comparisons."}</p>
        <Field label={t.searchLabel}><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.searchPlaceholder} /></Field>
      </Card>

      {filtersOpen && <div className="filters" data-tour="filters">
        <Field label={t.showOnlyLabel}>
          <select value={only} onChange={(e) => setOnly(e.target.value)}>
            <option value="">{t.allCategories}</option>
            {categories.map((c) => (
              <option key={c} value={c}>{categoryLabel(c, lang)}</option>
            ))}
          </select>
        </Field>

        <Field label={t.excludeLabel}>
          <CategoryMultiSelect
            options={categories}
            selected={excluded}
            onChange={setExcluded}
            placeholder={t.excludePlaceholder}
            clearLabel={t.clearExcluded}
            selectedCount={t.selectedCount}
            formatOption={(category) => categoryLabel(category, lang)}
          />
        </Field>

        <Field label={t.aumMinLabel}>
          <input type="number" min="0" value={minAum} onChange={(e) => setMinAum(e.target.value)} placeholder={t.aumPlaceholder} />
        </Field>

        <Field label={t.terMaxLabel}>
          <input type="number" min="0" step="0.01" value={maxTer} onChange={(e) => setMaxTer(e.target.value)} placeholder={t.terPlaceholder} />
        </Field>

        <Field label={t.missingLabel}>
          <select value={missing} onChange={(e) => setMissing(e.target.value)}>
            <option value="include">{t.include}</option>
            <option value="exclude">{t.exclude}</option>
          </select>
        </Field>

        <Field label="Watchlist">
          <button className={`button ${watchlistOnly ? "primary" : ""}`} onClick={() => setWatchlistOnly((value) => !value)}>Solo watchlist ({watchlist.length})</button>
        </Field>

        <Field label="Filtri colonne">
          <button className="button" onClick={() => { setColumnFilters({}); setOpenFilterKey(null); }}>Azzera filtri colonne</button>
        </Field>
        <Field label={lang === "it" ? "Strumenti complessi" : "Complex instruments"}>
          <label className="checkField"><input type="checkbox" checked={excludeLeveraged} onChange={(event) => setExcludeLeveraged(event.target.checked)} /> {lang === "it" ? "Escludi leva/inversi noti" : "Exclude known leveraged/inverse"}</label>
        </Field>
        <Field label={lang === "it" ? "Esempi di filtri (non consigli)" : "Example filters (not advice)"}>
          <select value="" onChange={(event) => applyScreeningPreset(event.target.value)}>
            <option value="">{lang === "it" ? "Scegli un esempio" : "Choose an example"}</option>
            <option value="pac">{lang === "it" ? "PAC: TER ≤0,25%, AUM ≥500M" : "Savings: TER ≤0.25%, AUM ≥500M"}</option>
            <option value="defensive">{lang === "it" ? "Volatilità 20G ≤15%" : "20D volatility ≤15%"}</option>
            <option value="dividend">{lang === "it" ? "Categoria dividendi/value" : "Dividend/value category"}</option>
            <option value="tactical">RSI ≤30</option>
          </select>
        </Field>
      </div>}

      <div className="actions" data-tour="actions">
        <Button type="button" variant="outline" className={`button ${viewMode === "simple" ? "primary" : ""}`} aria-pressed={viewMode === "simple"} onClick={applyEssentialColumns}>{lang === "it" ? "Semplice" : "Simple"}</Button>
        <Button type="button" variant="outline" className={`button ${viewMode === "expert" ? "primary" : ""}`} aria-pressed={viewMode === "expert"} onClick={applyAllColumns}>{lang === "it" ? "Esperto" : "Expert"}</Button>
        <Button type="button" variant="outline" className="button" onClick={() => setFiltersOpen((v) => !v)}>{filtersOpen ? t.hideFilters : t.showFilters}</Button>
      </div>
      <div className="screenerFiltersActive" aria-label={lang === "it" ? "Filtri attivi" : "Active filters"}>
        <span>{lang === "it" ? "Filtri attivi:" : "Active filters:"}</span>
        {search && <button className="button small" onClick={() => setSearch("")}>{t.searchLabel}: {search} ×</button>}
        {only && <button className="button small" onClick={() => setOnly("")}>{categoryLabel(only, lang)} ×</button>}
        {excluded.map((category) => <button key={category} className="button small" onClick={() => setExcluded((items) => items.filter((item) => item !== category))}>{lang === "it" ? "Escluso" : "Excluded"}: {categoryLabel(category, lang)} ×</button>)}
        {minAum && <button className="button small" onClick={() => setMinAum("")}>{t.aumMinLabel}: {minAum} ×</button>}
        {maxTer && <button className="button small" onClick={() => setMaxTer("")}>{t.terMaxLabel}: {maxTer}% ×</button>}
        {missing === "exclude" && <button className="button small" onClick={() => setMissing("include")}>{lang === "it" ? "Esclusi dati mancanti" : "Missing data excluded"} ×</button>}
        {watchlistOnly && <button className="button small" onClick={() => setWatchlistOnly(false)}>Watchlist ×</button>}
        {excludeLeveraged && <button className="button small" onClick={() => setExcludeLeveraged(false)}>{lang === "it" ? "Esclusi leva/inversi noti" : "Known leveraged/inverse excluded"} ×</button>}
        {Object.keys(columnFilters).filter((key) => Array.isArray(columnFilters[key]) ? columnFilters[key].length > 0 : columnFilters[key].min || columnFilters[key].max).map((key) => <button key={key} className="button small" onClick={() => setColumnFilters((current) => { const next = { ...current }; delete next[key]; return next; })}>{t.columns[key] || key}: {Array.isArray(columnFilters[key]) ? columnFilters[key].map((value) => key === "trend" ? localizedTrendLabel(value, t) : key === "category" ? categoryLabel(value, lang) : value).join(", ") : `${columnFilters[key].min || "−∞"} – ${columnFilters[key].max || "∞"}`} ×</button>)}
      </div>
      {filterMigrationNotice && <p className="hint" role="status">{lang === "it" ? "I vecchi filtri su score, trend e status sono stati rimossi perché gli indicatori sono cambiati." : "Old score, trend and status filters were removed because the indicators changed."} <button className="button small" onClick={() => setFilterMigrationNotice(false)}>{lang === "it" ? "Chiudi" : "Close"}</button></p>}
      <details className="dataStatus">
        <summary>{lang === "it" ? "Altro" : "More"}</summary>
        <div className="actions">
        {viewMode === "expert" && <button className="button" onClick={() => setColumnPickerOpen(true)}>{t.selectColumnsButton}</button>}
        <button className="button" onClick={clearFilters}>{t.resetFilters}</button>
        <button className="button" disabled={retrying} onClick={() => loadAll(true)}>{t.refreshQuotes}</button>
        <button className="button primary" onClick={() => setFlowOpen(true)}>{t.capitalFlows}</button>
        <button className="button primary" onClick={() => setSimulationsOpen(true)}>{t.simulations} ({simulations.length})</button>
        <button className="button" onClick={() => setPortfolioToolsOpen(true)}>{lang === "it" ? "Confronto e PAC" : "Compare and save"}</button>
        <Link href="/future-seasonality?scope=screener" className="button" onClick={(event) => {
          try {
            sessionStorage.setItem("etf_seasonality_filtered", JSON.stringify(filtered.map((row) => row.ticker)));
          } catch (error) {
            event.preventDefault();
            setError(`${lang === "it" ? "Impossibile trasferire i ticker filtrati" : "Cannot transfer filtered tickers"}: ${error.message}`);
          }
        }}>{lang === "it" ? "Stagionalità ETF filtrati" : "Seasonality of filtered ETFs"}</Link>
        </div>
        <WatchlistManager watchlist={watchlist} setWatchlist={setWatchlist} lang={lang} />
      </details>

      <div className="hint">{lang === "it" ? "Replica, distribuzione, copertura valutaria e struttura non sono disponibili in modo completo; alcune schede includono dati locali verificati. L'esclusione usa solo le categorie note e può essere incompleta." : "Replication, distribution, currency hedging and structure are not comprehensively available; some factsheets include locally verified data. Exclusion uses only known categories and may be incomplete."}</div>
      <div className="hint">{lang === "it" ? "I rendimenti usano chiusure rettificate Yahoo, senza sostituire i dati mancanti. Le rettifiche dipendono dal fornitore e non includono imposte o costi di negoziazione. Il prezzo e gli indicatori tecnici seguono le chiusure disponibili." : "Returns use Yahoo adjusted closes without replacing missing data. Adjustments depend on the provider and exclude taxes and trading costs. Price and technical indicators use available closes."}</div>
      <details className="dataStatus">
        <summary>{lang === "it" ? "Come leggere la forza del trend" : "How to read trend strength"}</summary>
        <p>{lang === "it" ? "Il prezzo viene confrontato con le medie delle ultime 20, 50 e 200 sedute. Sopra tutte indica trend positivo, sotto o pari a tutte debole; negli altri casi è neutro. È una fotografia del passato, non un consiglio né una previsione." : "Price is compared with its 20-, 50- and 200-session averages. Above all means positive, at or below all weak; otherwise neutral. This describes the past, not advice or a forecast."}</p>
        <details><summary>{lang === "it" ? "Formula e limiti" : "Formula and limits"}</summary><p>{lang === "it" ? "Forza = 100 × (numero di medie sotto il prezzo) / 3, arrotondato. Se manca un dato l'indicatore non è disponibile. Anche variazioni minime possono produrre 100: non misura il rendimento o il rischio." : "Strength = 100 × (number of averages below price) / 3, rounded. Missing inputs make the indicator unavailable. Even tiny changes can score 100; it is not a measure of return or risk."}</p></details>
      </details>
      {loading ? <LoadingIndicator>{statusText}</LoadingIndicator> : <div className="status">{error ? <span className="error">{t.statusError}: {error}</span> : statusText}</div>}
      {quoteCacheError && <p className="error" role="alert">{lang === "it" ? "Cache locale delle quotazioni non disponibile; alcune quotazioni potrebbero dover essere richieste nuovamente." : "Local quote cache unavailable; some quotes may need to be requested again."}</p>}
      <details className="dataStatus">
        <summary>{lang === "it" ? "Stato dei dati" : "Data status"}</summary>
        <p>{lang === "it" ? "Ultima risposta API" : "Last API response"}: {lastBatchAt ? new Date(lastBatchAt).toLocaleString(lang) : "-"} · {lang === "it" ? "Cache quotazioni fino a 10 minuti; la data di seduta non coincide necessariamente con l'aggiornamento." : "Quote cache up to 10 minutes; session date is not necessarily the retrieval time."}</p>
        <p>{lang === "it" ? "Ticker con errore" : "Tickers with errors"}: {rows.filter((row) => !row.ok).length}. {lang === "it" ? "Un errore non conferma un delisting." : "An error does not confirm a delisting."}</p>
        <p>{lang === "it" ? "Quotazione mancante tra le risposte valide" : "Missing price among valid responses"}: {rows.filter((row) => row.ok && !Number.isFinite(row.price)).length}</p>
        <p>{lang === "it" ? "Serie sospette" : "Suspicious series"}: {rows.filter((row) => row.priceQuality?.status === "invalid").length} · {lang === "it" ? "serie troppo brevi per il controllo" : "series too short for the check"}: {rows.filter((row) => row.priceQuality?.status === "insufficient").length} · {lang === "it" ? "strumenti con rettifiche mancanti" : "instruments with missing adjustments"}: {rows.filter((row) => row.missingAdjusted > 0).length}. {lang === "it" ? "Controllo euristico: può segnalare anche eventi reali." : "Heuristic check: real events can also be flagged."}</p>
        <button className="button small" disabled={loading || retrying || !rows.some((row) => !row.ok || row.priceQuality?.status === "invalid" || row.missingAdjusted > 0)} onClick={retryData}>{retrying ? (lang === "it" ? "Nuovo tentativo…" : "Retrying…") : (lang === "it" ? "Ritenta errori e serie da verificare" : "Retry failures and flagged series")}</button>
        {rows.some((row) => !row.ok) && <details><summary>{lang === "it" ? "Mostra errori" : "Show errors"}</summary><ul>{rows.filter((row) => !row.ok).map((row) => <li key={row.ticker}>{row.ticker}: {row.error || (lang === "it" ? "errore sconosciuto" : "unknown error")}</li>)}</ul></details>}
        <Link href="/future-seasonality" className="button">{lang === "it" ? "Analizza stagionalità watchlist" : "Analyze watchlist seasonality"}</Link>
      </details>
      {watchlistStorageError && <p className="error" role="alert">{lang === "it" ? "Impossibile leggere o salvare la watchlist nel browser: le modifiche potrebbero non essere persistenti." : "Could not read or save the watchlist in this browser: changes may not persist."}</p>}
      {total > 0 && (
        <div className="progress">
          <div style={{ width: `${Math.min(100, (loaded / total) * 100)}%` }} />
        </div>
      )}

      <div className="tableHint">{t.scrollHint}</div>
      <nav className="tablePagination" aria-label={lang === "it" ? "Pagine risultati" : "Result pages"}>
        <label>{lang === "it" ? "Righe per pagina" : "Rows per page"} <select value={tablePageSize} onChange={(event) => setTablePageSize(Number(event.target.value))}>
          <option value="50">50</option><option value="100">100</option><option value="250">250</option><option value="0">{lang === "it" ? "Tutte" : "All"}</option>
        </select></label>
        <button className="button small" disabled={currentPage <= 1} onClick={() => setTablePage((page) => Math.max(1, page - 1))}>{lang === "it" ? "Precedente" : "Previous"}</button>
        <span>{lang === "it" ? "Pagina" : "Page"} {currentPage} / {pageCount} · {pageRows.length} / {filtered.length}</span>
        <button className="button small" disabled={currentPage >= pageCount} onClick={() => setTablePage((page) => Math.min(pageCount, page + 1))}>{lang === "it" ? "Successiva" : "Next"}</button>
      </nav>
      <div className="tableWrap" data-tour="table" role="region" tabIndex={0} aria-label={lang === "it" ? "Risultati dello screener, scorri orizzontalmente" : "Screener results, scroll horizontally"}>
        <Table className={`table ${viewMode === "simple" ? "screenerSimpleTable" : ""}`}>
          <colgroup>
            {orderedVisibleColumns.map((key) => (
              <col key={`col-${key}`} className={`tableCol-${key}`} style={COLUMN_WIDTHS[key] ? { width: `max(140px, ${COLUMN_WIDTHS[key]})` } : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {orderedVisibleColumns.map((key) => (
                <Th key={key} className={`col-${key} ${key === "name" ? "screenerSticky" : ""}`} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  <ColumnHeader
                    label={t.columns[key] || key}
                    keyName={key}
                    disableSort={key === "insights"}
                    activeKey={sort.key}
                    dir={sort.dir}
                    helpText={t.columnHelp[key]}
                    isOpen={openHeaderKey === key}
                    onHeaderOpenChange={(open) => { setOpenHeaderKey(open ? key : null); if (open) setOpenFilterKey(null); }}
                    onSort={() => doSort(key)}
                    filterType={key === "insights" ? null : NUMERIC_COLUMN_KEYS.has(key) ? "numeric" : "categorical"}
                    filterOptions={columnOptionsMap[key]}
                    formatFilterOption={key === "category" ? (category) => categoryLabel(category, lang) : key === "trend" ? (value) => localizedTrendLabel(value, t) : key === "smaCross" ? (value) => value === "golden" ? "Golden" : value === "death" ? "Death" : (lang === "it" ? "Non disponibile" : "Unavailable") : undefined}
                    filterValue={columnFilters[key]}
                    isFilterOpen={openFilterKey === key}
                    onFilterOpenChange={(open) => { setOpenFilterKey(open ? key : null); if (open) setOpenHeaderKey(null); }}
                    onFilterChange={(value) => setColumnFilters((prev) => ({ ...prev, [key]: value }))}
                    onClearFilter={() =>
                      setColumnFilters((prev) => {
                        const next = { ...prev };
                        delete next[key];
                        return next;
                      })
                    }
                    t={t}
                  />
                </Th>
              ))}
            </tr>
          </thead>
          {tableBody}
        </Table>
      </div>

      {flowOpen && (
        <div className="modalBackdrop" onMouseDown={() => setFlowOpen(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modalHead">
              <div>
                <h2>{t.flowTitle}</h2>
                <div className="hint">{t.flowHint}</div>
              </div>
              <button className="button" onClick={() => setFlowOpen(false)}>{t.modalClose}</button>
            </div>
            <div className="tabs flowTabs">
              {FLOW_PERIODS.map((period) => <button key={period.key} className={`tab ${flowPeriod === period.key ? "active" : ""}`} onClick={() => setFlowPeriod(period.key)}>{period.label}</button>)}
            </div>
            <div className="flowGrid">
              <div className="flowPanel">
                <h3>{t.flowIn} (Top {CAPITAL_FLOW_LIMIT})</h3>
                {selectedFlow.inflow.length ? (
                  selectedFlow.inflow.map((item) => (
                    <div key={item.ticker} className="flowRow">
                      <span><strong>{item.ticker}</strong> · {item.name}<small>{categoryLabel(item.category, lang)} · RVOL {item.rvol == null ? "-" : `${fmt(item.rvol, 1)}x`}</small><FlowReturns item={item} /></span>
                      <strong className={cls(item[flowPeriod])}>{pct(item[flowPeriod])}</strong>
                    </div>
                  ))
                ) : (
                  <div className="muted">{t.noData}</div>
                )}
              </div>
              <div className="flowPanel">
                <h3>{t.flowOut} (Top {CAPITAL_FLOW_LIMIT})</h3>
                {selectedFlow.outflow.length ? (
                  selectedFlow.outflow.map((item) => (
                    <div key={item.ticker} className="flowRow">
                      <span><strong>{item.ticker}</strong> · {item.name}<small>{categoryLabel(item.category, lang)} · RVOL {item.rvol == null ? "-" : `${fmt(item.rvol, 1)}x`}</small><FlowReturns item={item} /></span>
                      <strong className={cls(item[flowPeriod])}>{pct(item[flowPeriod])}</strong>
                    </div>
                  ))
                ) : (
                  <div className="muted">{t.noData}</div>
                )}
              </div>
            </div>
            <div className="flowGrid">
              <div className="flowPanel">
                <h3>{lang === "it" ? "Forza media categorie" : "Average category strength"}</h3>
                {capitalFlow.categoryDemand.map((item) => (
                  <div key={item.category} className="flowRow"><span><strong>{categoryLabel(item.category, lang)}</strong><small>{item.count} ETF · {lang === "it" ? "RVOL medio" : "Average RVOL"} {item.rvol == null ? "-" : `${fmt(item.rvol, 1)}x`}</small></span><strong className={cls(item.value)}>{pct(item.value)}</strong></div>
                ))}
              </div>
              <div className="flowPanel">
                <h3>{lang === "it" ? "Lettura del segnale" : "Reading the signal"}</h3>
                <div className="hint">{lang === "it" ? "Confronta periodi diversi per distinguere variazioni recenti e rendimento piu persistente. Le classifiche non misurano flussi reali di capitale." : "Compare periods to distinguish recent changes from more persistent returns. These rankings do not measure actual capital flows."}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {purchaseDraft && <PurchaseModal t={t} draft={purchaseDraft} onChange={setPurchaseDraft} onConfirm={savePurchase} onClose={() => setPurchaseDraft(null)} />}

      {simulationsOpen && <SimulationsModal t={t} lang={lang} simulations={simulations} rows={rows} onClose={() => setSimulationsOpen(false)} onRemove={(id) => setSimulations((current) => current.filter((item) => item.id !== id))} />}
      {instrumentModal && <InstrumentModal row={instrumentModal} lang={lang} t={t} watchlist={watchlist} onToggleWatchlist={toggleWatchlist} onSelect={(row) => setInstrumentModal({ ...row, listings: instrumentModal.listings })} onSimulate={(row) => { setInstrumentModal(null); startPurchase(row, { trendLabel: localizedTrendLabel(trendStrength(row).label, t) }); }} onClose={() => setInstrumentModal(null)} />}
      {portfolioToolsOpen && <PortfolioTools rows={rows} lang={lang} onClose={() => setPortfolioToolsOpen(false)} />}

      {columnPickerOpen && (
        <ColumnSelectorModal
          t={t}
          visibleColumns={visibleColumns}
          onToggleColumn={toggleColumn}
          onPresetEssential={() => setVisibleColumns(DEFAULT_VISIBLE_COLUMNS)}
          onPresetAll={() => setVisibleColumns(ALL_COLUMN_KEYS)}
          onClose={() => setColumnPickerOpen(false)}
        />
      )}

      {guideOpen && <GuideModal t={t} initialView={guideView} onClose={() => setGuideOpen(false)} />}

      {profileOpen && <ProfileSettingsModal profile={profile} onChange={setProfile} onClose={() => setProfileOpen(false)} />}

      {statusModal && (
        <StatusModal
          t={t}
          lang={lang}
          data={statusModal}
          onClose={() => setStatusModal(null)}
        />
      )}

      {analysisModal && <InstrumentModal row={analysisModal.row} lang={lang} t={t} focusTrend watchlist={watchlist} onToggleWatchlist={toggleWatchlist} onSelect={(row) => setAnalysisModal((current) => ({ ...current, row: { ...row, listings: current.row.listings } }))} onSimulate={(row) => { setAnalysisModal(null); startPurchase(row, { trendLabel: localizedTrendLabel(trendStrength(row).label, t) }); }} onClose={() => setAnalysisModal(null)} />}

      {preferencesHydrated && cookieConsent == null && (
        <CookieConsentModal
          t={t}
          onAccept={() => onCookieConsent("accepted")}
          onReject={() => onCookieConsent("rejected")}
        />
      )}

      {tourStep != null && <GuidedTour lang={lang} step={tourStep} onChange={setTourStep} onClose={() => { writeCookieJson(COOKIE_TOUR_COMPLETED, true); setTourStep(null); }} />}

      <footer className="legalFooter">
        <h3>{t.legalTitle}</h3>
        <p>{t.legalBody}</p>
        <p>{t.legalBody2}</p>
        <p className="dataSourceNote">{t.dataSourceNote}</p>
      </footer>
    </main>
  );
}

function Field({ label, children }) {
  const id = useId();
  const isGroup = children.type === "label" || children.type === "button";
  return (
    <div className="field">
      {isGroup ? <span className="fieldLabel">{label}</span> : <label htmlFor={id}>{label}</label>}
      {isGroup ? children : cloneElement(children, { id })}
    </div>
  );
}

function CategoryMultiSelect({ id, options, selected, onChange, placeholder, clearLabel, selectedCount, formatOption }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDocMouseDown(event) {
      if (!ref.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  function toggle(value) {
    onChange(selected.includes(value) ? selected.filter((x) => x !== value) : [...selected, value]);
  }

  return (
    <div className="multiSelect" ref={ref}>
      <button id={id} type="button" className="multiTrigger" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>{selected.length ? selectedCount(selected.length) : placeholder}</span>
        <span className={`chevron ${open ? "open" : ""}`}>▾</span>
      </button>

      {open && (
        <div className="multiMenu">
          <div className="multiOptions">
            {options.map((item) => (
              <label key={item} className="multiOption">
                <input type="checkbox" checked={selected.includes(item)} onChange={() => toggle(item)} />
                <span>{formatOption(item)}</span>
              </label>
            ))}
          </div>
          <button type="button" className="button small ghost" onClick={() => onChange([])}>
            {clearLabel}
          </button>
        </div>
      )}

      {!!selected.length && (
        <div className="chipRow">
          {selected.map((item) => (
            <button key={item} type="button" className="chip" onClick={() => toggle(item)}>
              {formatOption(item)} ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ColumnHeader({
  label,
  keyName,
  disableSort,
  activeKey,
  dir,
  helpText,
  isOpen,
  onHeaderOpenChange,
  onSort,
  filterType,
  filterOptions,
  formatFilterOption,
  filterValue,
  isFilterOpen,
  onFilterOpenChange,
  onFilterChange,
  onClearFilter,
  t,
}) {
  const isActive = activeKey === keyName;
  const sortChar = isActive ? (dir > 0 ? "▲" : "▼") : "↕";
  const hasFilter = filterType === "numeric"
    ? !!(filterValue && (filterValue.min !== "" && filterValue.min != null || filterValue.max !== "" && filterValue.max != null))
    : !!(filterValue && filterValue.length);

  return (
    <span className="columnHead">
      <Popover.Root open={isOpen} onOpenChange={onHeaderOpenChange}>
        <Popover.Trigger className="columnLabel"><span>{label}</span></Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner className="filterPositioner" side="top" sideOffset={8} align="start" collisionPadding={12}>
            <Popover.Popup className="headerTooltip" aria-label={`${t.filterInfoLabel}: ${label}`}>
              {helpText || label}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {!disableSort && <button
        type="button"
        className={`sortArrowButton ${isActive ? "active" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          onSort();
        }}
        aria-label={`Sort by ${label}`}
        title={`Sort by ${label}`}
      >
        <span className={`sortArrow ${isActive ? "active" : ""}`}>{sortChar}</span>
      </button>}
      {filterType && <Popover.Root open={isFilterOpen} onOpenChange={onFilterOpenChange}>
        <Popover.Trigger
          className={`filterButton ${hasFilter ? "active" : ""}`}
          aria-label={`${t.filterButtonLabel}: ${label}`}
          title={t.filterButtonLabel}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M1 1.8h14L9.6 8.4v5l-3.2 1.8v-6.8L1 1.8z" fill="currentColor" />
          </svg>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner className="filterPositioner" sideOffset={8} align="start" collisionPadding={12}>
            <Popover.Popup className="filterPanel" aria-label={`${t.filterButtonLabel}: ${label}`}>
              <ColumnFilterPanel
                type={filterType}
                options={filterOptions || []}
                formatOption={formatFilterOption}
                value={filterValue}
                onChange={onFilterChange}
                onClear={onClearFilter}
                t={t}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>}
    </span>
  );
}

function ColumnFilterPanel({ type, options, value, onChange, onClear, t, formatOption = (option) => option }) {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(50);

  if (type === "numeric") {
    const min = value?.min ?? "";
    const max = value?.max ?? "";
    return (
      <>
        <div className="filterRangeRow">
          <input
            type="number"
            className="filterRangeInput"
            aria-label={t.filterMin}
            placeholder={t.filterMin}
            value={min}
            onChange={(e) => onChange({ min: e.target.value, max })}
          />
          <input
            type="number"
            className="filterRangeInput"
            aria-label={t.filterMax}
            placeholder={t.filterMax}
            value={max}
            onChange={(e) => onChange({ min, max: e.target.value })}
          />
        </div>
        <button type="button" className="button small ghost" onClick={onClear}>{t.filterClear}</button>
      </>
    );
  }

  const selected = value || [];
  const q = query.trim().toLowerCase();
  const filteredOptions = q ? options.filter((o) => String(formatOption(o)).toLowerCase().includes(q)) : options;

  function toggle(opt) {
    onChange(selected.includes(opt) ? selected.filter((x) => x !== opt) : [...selected, opt]);
  }

  return (
    <>
      {options.length > 8 && (
        <input
          className="filterSearchInput"
          aria-label={t.filterSearchPlaceholder}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setVisibleCount(50); }}
          placeholder={t.filterSearchPlaceholder}
        />
      )}
      <div className="multiOptions filterOptionsList">
        {filteredOptions.slice(0, visibleCount).map((opt) => (
          <label key={opt} className="multiOption">
            <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
            <span>{formatOption(opt)}</span>
          </label>
        ))}
        {visibleCount < filteredOptions.length && (
          <button type="button" className="button small" onClick={() => setVisibleCount((count) => count + 50)}>
            {t.filterShowMore} ({Math.min(visibleCount, filteredOptions.length)}/{filteredOptions.length})
          </button>
        )}
        {!filteredOptions.length && <div className="muted">{t.filterNoOptions}</div>}
      </div>
      <button type="button" className="button small ghost" onClick={() => onChange([])}>{t.filterClear}</button>
    </>
  );
}

function Th({ children, className, ...props }) {
  return <th className={className} {...props}>{children}</th>;
}

function FlowReturns({ item }) {
  return (
    <small className="flowReturns">
      {FLOW_PERIODS.map((period) => <span key={period.key}>{period.label} <strong className={cls(item[period.key])}>{pct(item[period.key])}</strong></span>)}
    </small>
  );
}

function PurchaseModal({ t, draft, onChange, onConfirm, onClose }) {
  const valid = Number(draft.quantity) > 0 && Number(draft.price) > 0;
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal purchaseModal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modalHead"><div><h2>{t.buyTitle}</h2><div className="hint">{draft.row.ticker} · {draft.row.name}</div></div><button className="button" onClick={onClose}>{t.modalClose}</button></div>
        <div className="purchaseFields">
          <Field label={t.buyQuantity}><input autoFocus type="number" min="0.0001" step="any" value={draft.quantity} onChange={(event) => onChange({ ...draft, quantity: event.target.value })} /></Field>
          <Field label={`${t.buyPrice} (${draft.row.currency || "-"})`}><input type="number" min="0.0001" step="any" value={draft.price} onChange={(event) => onChange({ ...draft, price: event.target.value })} /></Field>
        </div>
        <button className="button primary" disabled={!valid} onClick={onConfirm}>{t.buyConfirm}</button>
      </div>
    </div>
  );
}

function SimulationsModal({ t, lang, simulations, rows, onClose, onRemove }) {
  const currentByTicker = new Map(rows.filter((row) => row.ok).map((row) => [row.ticker, row]));
  const locale = lang === "it" ? "it-IT" : "en-US";
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal simulationsModal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modalHead"><div><h2>{t.simulationsTitle}</h2><div className="hint">{t.simulationsHint}</div></div><button className="button" onClick={onClose}>{t.modalClose}</button></div>
        {!simulations.length ? <div className="loadingBox">{t.noData}</div> : <div className="simulationList">
          {simulations.map((simulation) => {
            const current = currentByTicker.get(simulation.ticker)?.price;
            const invested = simulation.quantity * simulation.purchasePrice;
            const currentValue = current != null && Number.isFinite(Number(current)) ? simulation.quantity * current : null;
            const returnValue = currentValue == null ? null : ((currentValue / invested) - 1) * 100;
            const frozen = simulation.snapshot;
            return <section className="simulationRow" key={simulation.id}>
              <div className="simulationMain"><strong>{simulation.ticker}</strong><span>{simulation.name}</span><small>{t.simulationDate}: {new Date(simulation.purchasedAt).toLocaleDateString(locale)} · {simulation.quantity} x {formatPrice(simulation.purchasePrice, simulation.currency)}</small></div>
              <div className="simulationValues"><span>{t.currentPrice}<strong>{formatPrice(current, simulation.currency)}</strong></span><span>{t.investment}<strong>{formatPrice(invested, simulation.currency)}</strong></span><span>{t.currentValue}<strong>{formatPrice(currentValue, simulation.currency)}</strong></span><span>{t.returnSinceBuy}<strong className={cls(returnValue)}>{pct(returnValue)}</strong></span></div>
              <div className="frozenMetrics"><strong>{t.frozenMetrics}</strong><span>{t.columns.score}: {trendStrength(frozen).score ?? "-"} · {localizedTrendLabel(trendStrength(frozen).label, t)}</span><small>RSI {fmt(frozen.rsi14, 1)} · 1M {pct(frozen.monthReturn)} · RVOL {fmt(frozen.relativeVolume, 1)}x · Vol 20D {fmt(frozen.volatility20d, 1)}%</small></div>
              <button className="button small" onClick={() => onRemove(simulation.id)}>{t.removeSimulation}</button>
            </section>;
          })}
        </div>}
      </div>
    </div>
  );
}

function InstrumentModal({ row, lang, t, focusTrend = false, watchlist, onToggleWatchlist, onSelect, onSimulate, onClose }) {
  const modalRef = useModalFocus(onClose);
  const trend = trendStrength(row);
  const facts = fundFacts(row);
  const unknown = lang === "it" ? "Non disponibile" : "Unavailable";
  const trendDetails = <section aria-label={lang === "it" ? "Dettaglio andamento" : "Trend details"}>
    <h3>{lang === "it" ? "Andamento e forza del trend" : "Trend and trend strength"}</h3>
    <p><strong>{localizedTrendLabel(trend.label, t)} · {t.columns.score}: {trend.score == null ? unknown : `${trend.score}/100`}</strong></p>
    <p>{lang === "it" ? "Prezzo" : "Price"}: {formatPrice(row.price, row.currency)} · SMA20: {formatPrice(row.sma20, row.currency)} · SMA50: {formatPrice(row.sma50, row.currency)} · SMA200: {formatPrice(row.sma200, row.currency)}</p>
    {trend.comparisons.length ? <ul className="statusReasonList">{[20, 50, 200].map((days, index) => <li key={days}>{lang === "it" ? "Il prezzo è" : "Price is"} {trend.comparisons[index] ? (lang === "it" ? "sopra" : "above") : (lang === "it" ? "sotto o pari a" : "at or below")} {lang === "it" ? "la media a" : "the average over"} {days} {lang === "it" ? "sedute" : "sessions"}.</li>)}</ul> : <p>{lang === "it" ? "Dati insufficienti per il trend: servono prezzo e tutte e tre le medie." : "Insufficient trend data: price and all three averages are required."}</p>}
    <details><summary>{lang === "it" ? "Formula e limiti" : "Formula and limits"}</summary><p>{lang === "it" ? "100 × medie sotto il prezzo / 3, arrotondato. Non considera entità del movimento, rischio o rendimenti futuri." : "100 × averages below price / 3, rounded. This ignores magnitude, risk and future returns."}</p></details>
  </section>;
  return <div className="modalBackdrop" onMouseDown={onClose}>
    <div ref={modalRef} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={row.name || row.ticker} onMouseDown={(event) => event.stopPropagation()}>
      <div className="modalHead"><div><h2>{row.name || row.ticker}</h2><p>{row.ticker} · {row.exchange || "-"} · {row.currency || "-"}</p></div><button className="button" onClick={onClose}>{t.modalClose}</button></div>
      <p className="hint">{lang === "it" ? "Dati della quotazione selezionata, non combinati con le altre borse." : "Data belong to the selected listing and are not combined across exchanges."}</p>
      {row.listings?.length > 1 && <div><strong>{lang === "it" ? "Quotazioni disponibili nei risultati" : "Listings available in results"}</strong><div className="actions">{row.listings.map((item) => <button key={item.ticker} className={`button small ${item.ticker === row.ticker ? "primary" : ""}`} onClick={() => onSelect(item)}>{item.ticker} · {item.exchange || "—"} · {item.currency || "—"}</button>)}</div></div>}
      {focusTrend && trendDetails}
      <details open={!focusTrend}>
      <summary><strong>{lang === "it" ? "Scheda del fondo" : "Fund facts"}</strong></summary>
      <p className="hint">{lang === "it" ? "I dati mancanti non sono forniti da Yahoo o non sono verificati localmente; non vengono dedotti dai prezzi." : "Missing facts are not supplied by Yahoo or verified locally; they are not inferred from prices."}</p>
      <dl>
        <dt>{lang === "it" ? "Esposizione indicativa" : "Indicative exposure"}</dt><dd>{facts.replication === "physical" && facts.group === "gold" ? (lang === "it" ? "Oro fisico" : "Physical gold") : (row.categories || []).length ? row.categories.map((category) => categoryLabel(category, lang)).join(" · ") : unknown}</dd>
        <dt>ISIN</dt><dd>{facts.isin || unknown}</dd>
        <dt>{lang === "it" ? "Distribuzione" : "Distribution"}</dt><dd>{facts.distribution === "accumulation" ? (lang === "it" ? "Accumulazione, indicata nel nome della classe locale; verificare la scheda" : "Accumulating, indicated in the local share-class name; check the fund document") : facts.distribution === "none" ? (lang === "it" ? "Nessun reddito distribuito" : "No income distributed") : unknown}</dd>
        <dt>{lang === "it" ? "Replica" : "Replication"}</dt><dd>{facts.replication === "physical" ? (lang === "it" ? "Fisica" : "Physical") : unknown}</dd>
        <dt>{lang === "it" ? "Copertura valutaria" : "Currency hedging"}</dt><dd>{unknown}</dd>
        <dt>{lang === "it" ? "Domicilio" : "Domicile"}</dt><dd>{facts.domicile === "Ireland" ? (lang === "it" ? "Irlanda" : "Ireland") : unknown}</dd>
        <dt>UCITS</dt><dd>{facts.ucits === false ? "No" : unknown}</dd>
        <dt>{lang === "it" ? "Dimensione del fondo" : "Fund size"}</dt><dd>{row.netAssets == null ? unknown : `${formatAum(row.netAssets)} · ${lang === "it" ? "valuta non verificata" : "currency unverified"}`}</dd>
        <dt>{lang === "it" ? "Seduta dei prezzi" : "Price session"}</dt><dd>{row.lastDate ? new Date(row.lastDate).toLocaleDateString(lang === "it" ? "it-IT" : "en-US") : unknown}</dd>
        <dt>{lang === "it" ? "Fonte e aggiornamento" : "Source and retrieved"}</dt><dd>Yahoo Finance · {row.fetchedAt ? new Date(row.fetchedAt).toLocaleString(lang === "it" ? "it-IT" : "en-US") : unknown}</dd>
        <dt>{lang === "it" ? "Storico archiviato" : "Archived history"}</dt><dd>{row.archive ? `#${row.archive.id} · ${new Date(row.archive.fetchedAt).toLocaleString(lang === "it" ? "it-IT" : "en-US")}` : unknown}</dd>
      </dl>
      {facts.source && <p><a href={facts.source} target="_blank" rel="noreferrer">{lang === "it" ? "Scheda della classe e documenti del fondo" : "Share-class factsheet and fund documents"}</a> · {lang === "it" ? "fonte locale, data di verifica non disponibile" : "local source, verification date unavailable"}</p>}
      <p className="hint">{lang === "it" ? "Composizione effettiva, valuta degli strumenti sottostanti e documenti non sono verificati automaticamente." : "Actual holdings, underlying currency exposure and documents are not automatically verified."}</p>
      </details>
      {row.priceQuality && <p className="hint">{lang === "it" ? "Qualità della serie" : "Series quality"}: {row.priceQuality.status === "invalid" ? (lang === "it" ? "sospetta: verificare" : "suspicious: verify") : row.priceQuality.status === "insufficient" ? (lang === "it" ? "storico insufficiente per il controllo" : "insufficient history for the check") : (lang === "it" ? "nessuna anomalia rilevata dal controllo euristico" : "no anomaly detected by the heuristic")} · {lang === "it" ? "rettifiche mancanti" : "missing adjustments"}: {row.missingAdjusted ?? unknown}</p>}
      {!focusTrend && trendDetails}
      <p>{lang === "it" ? "Prezzo" : "Price"}: {formatPrice(row.price, row.currency)} · 1 {lang === "it" ? "anno" : "year"}: {pct(row.year1Return)} · {t.columns.ter}: {row.ter == null ? "-" : `${fmt(row.ter)}%`}</p>
      <div className="actions"><button className="button" onClick={() => onToggleWatchlist(row.ticker)}>{watchlist.includes(row.ticker) ? (lang === "it" ? "Rimuovi dalla watchlist" : "Remove from watchlist") : (lang === "it" ? "Aggiungi alla watchlist" : "Add to watchlist")}</button><button className="button" onClick={() => onSimulate(row)}>{lang === "it" ? "Simula" : "Simulate"}</button><Link className="button" href={`/future-seasonality?ticker=${encodeURIComponent(row.ticker)}`}>{lang === "it" ? "Stagionalità" : "Seasonality"}</Link><a className="button" href={tradingViewUrl(row.ticker)} target="_blank" rel="noreferrer">{lang === "it" ? "Grafico" : "Chart"}</a></div>
    </div>
  </div>;
}

function StatusModal({ t, lang, data, onClose }) {
  const reasons = data.reasons?.[lang] || data.reasons?.it || [];
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal statusModal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <div>
            <h2>
              {data.ticker} · <span className={`statusBadge ${statusTone(data.statusKey)}`}>{t.statusLabels[data.statusKey] || data.statusKey}</span>
            </h2>
            <div className="hint">{data.name} — {t.statusModalHint}</div>
            <div className="hint">Profilo: {data.profileMode === "long" ? "Long term" : data.profileMode === "short" ? "Short term" : "Custom"}</div>
          </div>
          <button className="button" onClick={onClose}>{t.modalClose}</button>
        </div>
        {data.points != null && (
          <div className="hint">{t.statusPointsLabel}: <strong>{data.points}/100</strong> · Strong Buy &gt;=75 · Buy &gt;=55 · Hold &gt;=35 · Sell &lt;35.</div>
        )}
        {data.smaCross && (
          <div className="hint">
            {data.smaCross.regime === "golden" ? "Golden Regime" : "Death Regime"} · ultimo cross: {data.smaCross.lastCrossDate ? new Date(data.smaCross.lastCrossDate).toLocaleDateString(lang === "it" ? "it-IT" : "en-US") : "storico non disponibile"} · {data.smaCross.sessionsSinceCross ?? "-"} sedute · SMA50/SMA200 {fmt(data.smaCross.distancePercent, 1)}%{data.smaCross.isRecent ? " · SEGNALE RECENTE" : ""}
          </div>
        )}
        <div className="analysisGrid">
          {(data.selectedMetrics || []).map((metric) => {
            const detail = profileMetricDetail(metric, data.row);
            return <div className="analysisRow" key={metric}><span><strong>{detail.label}</strong><small>{detail.value} · {detail.rule}</small></span><strong className={detail.points > 0 ? "positive" : detail.points < 0 ? "negative" : "muted"}>{detail.points > 0 ? "+" : ""}{detail.points}</strong></div>;
          })}
        </div>
        <ul className="statusReasonList">
          {reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function profileMetricDetail(metric, row = {}) {
  const value = row[metric];
  const details = {
    trend: ["Trend", row.trend || "-", "Forte = +2; Debole = -2; Neutro = 0", row.trend === "Forte" ? 2 : row.trend === "Debole" ? -2 : 0],
    rsi14: ["RSI 14", fmt(value, 1), "55-69.9 = +2; 45-54.9 = 0; altri valori = -1", value >= 55 && value < 70 ? 2 : value >= 45 && value < 55 ? 0 : -1],
    positive10: ["Positivi 10G", `${value ?? "-"}/10`, ">=7 = +2; 5-6 = 0; <5 = -2", value >= 7 ? 2 : value >= 5 ? 0 : -2],
    positive20: ["Positivi 20G", `${value ?? "-"}/20`, ">=14 = +2; 10-13 = +1; 7-9 = 0; <7 = -2", value >= 14 ? 2 : value >= 10 ? 1 : value >= 7 ? 0 : -2],
    streak: ["Serie positiva 20G", `${value ?? "-"} sedute`, ">=3 = +1; 0 = -1; altrimenti = 0", value >= 3 ? 1 : value === 0 ? -1 : 0],
    distanceSma20: ["Distanza SMA20", `${fmt(value, 1)}%`, "tra -3% e +10% = +1; oltre |20%| = -2; altrimenti = -1", value >= -3 && value <= 10 ? 1 : Math.abs(value) > 20 ? -2 : -1],
    rvol: ["RVOL", `${fmt(row.relativeVolume, 2)}x`, ">=1.3x = +1; <0.7x = -1; altrimenti = 0", row.relativeVolume >= 1.3 ? 1 : row.relativeVolume < 0.7 ? -1 : 0],
    volatility20d: ["Volatilita 20G", `${fmt(value, 1)}%`, "<=18% = +1; >32% = -1; altrimenti = 0", value <= 18 ? 1 : value > 32 ? -1 : 0],
    monthReturn: ["Rendimento 1M", `${fmt(value, 1)}%`, ">+3% = +1; <-3% = -1; altrimenti = 0", value > 3 ? 1 : value < -3 ? -1 : 0],
    dailyReturn: ["Rendimento 1G", `${fmt(value, 1)}%`, ">0% = +1; <0% = -1", value > 0 ? 1 : value < 0 ? -1 : 0],
    threeDayReturn: ["Rendimento 3G", `${fmt(value, 1)}%`, ">0% = +1; <0% = -1", value > 0 ? 1 : value < 0 ? -1 : 0],
    weekReturn: ["Rendimento 1S", `${fmt(value, 1)}%`, ">0% = +1; <0% = -1", value > 0 ? 1 : value < 0 ? -1 : 0],
    distance52wHigh: ["Distanza massimo 52S", `${fmt(value, 1)}%`, ">=-5% = +1; <-30% = -1; altrimenti = 0", value >= -5 ? 1 : value < -30 ? -1 : 0],
    maxDrawdown52w: ["Drawdown massimo 52S", `${fmt(value, 1)}%`, ">=-12% = +1; <-30% = -1; altrimenti = 0", value >= -12 ? 1 : value < -30 ? -1 : 0],
    distanceSma200: ["Distanza SMA200", `${fmt(value, 1)}%`, "tra -8% e -3% = +2; tra -3% e +8% = +1; <-15% = -1", value >= -8 && value <= -3 ? 2 : value >= -3 && value <= 8 ? 1 : value < -15 ? -1 : 0],
    smaCross: ["Cross SMA50/200", row.smaCross?.regime || "-", "Golden = +2; Death = -2", row.smaCross?.regime === "golden" ? 2 : row.smaCross?.regime === "death" ? -2 : 0],
    drawdownFromAth: ["Drawdown da ATH", `${fmt(value, 1)}%`, "<=-25% = +2; <=-15% = +1; <=-5% = 0; altrimenti = -1", value <= -25 ? 2 : value <= -15 ? 1 : value <= -5 ? 0 : -1],
    range52wPosition: ["Posizione 52W", `${fmt(value, 1)}%`, "20%-40% = +2; <20% = +1; >80% = -1", value >= 20 && value <= 40 ? 2 : value < 20 ? 1 : value > 80 ? -1 : 0],
    year1Return: ["Rendimento 1Y", `${fmt(value, 1)}%`, ">+8% = +1; <0% = -1; altrimenti = 0", value > 8 ? 1 : value < 0 ? -1 : 0],
    quality: ["Qualita fondo", `${value ?? 0}/5`, ">=3 = +1; <=1 = -1; altrimenti = 0", value >= 3 ? 1 : value <= 1 ? -1 : 0],
  };
  const [label, formattedValue, rule, points] = details[metric] || [metric, "-", "Nessuna regola", 0];
  return { label, value: formattedValue, rule, points };
}

function MetricAnalysisModal({ data, lang, onClose }) {
  const row = data.row;
  const isTrend = data.type === "trend";
  const scoreParts = [
    ["Prezzo > SMA20", row.price != null && row.sma20 != null, row.price > row.sma20 ? 12 : 0],
    ["SMA20 > SMA50", row.sma20 != null && row.sma50 != null, row.sma20 > row.sma50 ? 10 : 0],
    ["SMA50 > SMA200", row.sma50 != null && row.sma200 != null, row.sma50 > row.sma200 ? 10 : 0],
    ["RSI14", row.rsi14 != null, row.rsi14 == null ? 0 : Math.min(Math.max((row.rsi14 - 35) / 1.3, 0), 20)],
    ["Positivi 20G", row.positive20 != null, row.positive20 == null ? 0 : Math.min(Math.max((row.positive20 / 20) * 18, 0), 18)],
    ["RVOL", row.relativeVolume != null, row.relativeVolume == null ? 0 : Math.min(Math.max((row.relativeVolume - 0.8) * 12, 0), 10)],
    ["Volatilita 20G", row.volatility20d != null, row.volatility20d == null ? 0 : Math.min(Math.max((35 - row.volatility20d) * 0.16, 0), 10)],
    ["Distanza SMA20", row.distanceSma20 != null, row.distanceSma20 == null ? 0 : Math.min(Math.max((30 - Math.abs(row.distanceSma20)) * 0.25, 0), 10)],
    ["Qualita fondo", row.quality != null, row.quality || 0],
  ];
  const strong = row.price > row.sma20 && row.sma20 > row.sma50 && row.sma50 > row.sma200;
  const weak = row.price <= row.sma20 && row.price <= row.sma50 && row.sma20 <= row.sma50;
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal statusModal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modalHead"><div><h2>{row.ticker} · {isTrend ? `Trend ${data.trendLabel}` : `Score ${data.score}`}</h2><div className="hint">{row.name}</div></div><button className="button" onClick={onClose}>{lang === "it" ? "Chiudi" : "Close"}</button></div>
        {isTrend ? (
          <>
            <p className="hint">Regola: Forte se Prezzo &gt; SMA20 &gt; SMA50 &gt; SMA200. Debole se Prezzo &lt;= SMA20, Prezzo &lt;= SMA50 e SMA20 &lt;= SMA50. Altrimenti Neutro.</p>
            <ul className="statusReasonList">
              <li>Prezzo {fmt(row.price, 2)} {row.price > row.sma20 ? ">" : "<="} SMA20 {fmt(row.sma20, 2)}.</li>
              <li>SMA20 {fmt(row.sma20, 2)} {row.sma20 > row.sma50 ? ">" : "<="} SMA50 {fmt(row.sma50, 2)}.</li>
              <li>SMA50 {fmt(row.sma50, 2)} {row.sma50 > row.sma200 ? ">" : "<="} SMA200 {fmt(row.sma200, 2)}.</li>
              <li><strong>{strong ? "Tutte le condizioni rialziste sono vere: Trend Forte." : weak ? "Tutte le condizioni ribassiste sono vere: Trend Debole." : "Le condizioni non sono completamente allineate: Trend Neutro."}</strong></li>
            </ul>
          </>
        ) : (
          <>
            <p className="hint">Score = somma delle componenti seguenti, limitata tra 0 e 100. La stagionalita non entra nel calcolo.</p>
            <div className="analysisGrid">
              {scoreParts.map(([label, available, points]) => <div className="analysisRow" key={label}><span>{label}<small>{available ? scoreInputValue(label, row) : "dato non disponibile"}</small></span><strong>{available ? `+${Number(points).toFixed(1)}` : "-"}</strong></div>)}
            </div>
            <p className="hint"><strong>Totale calcolato: {Math.round(scoreParts.reduce((total, [, available, points]) => total + (available ? points : 0), 0))}</strong> · Score esposto: {data.score}. Eventuali decimali vengono arrotondati dal backend.</p>
          </>
        )}
      </div>
    </div>
  );
}

function scoreInputValue(label, row) {
  if (label === "Prezzo > SMA20") return `Prezzo ${fmt(row.price, 2)} / SMA20 ${fmt(row.sma20, 2)}`;
  if (label === "SMA20 > SMA50") return `SMA20 ${fmt(row.sma20, 2)} / SMA50 ${fmt(row.sma50, 2)}`;
  if (label === "SMA50 > SMA200") return `SMA50 ${fmt(row.sma50, 2)} / SMA200 ${fmt(row.sma200, 2)}`;
  if (label === "RSI14") return `RSI ${fmt(row.rsi14, 1)}: max(0, min(20, (RSI - 35) / 1.3))`;
  if (label === "Positivi 20G") return `${row.positive20}/20: max(0, min(18, Positivi / 20 * 18))`;
  if (label === "RVOL") return `${fmt(row.relativeVolume, 2)}x: max(0, min(10, (RVOL - 0.8) * 12))`;
  if (label === "Volatilita 20G") return `${fmt(row.volatility20d, 1)}%: max(0, min(10, (35 - Vol) * 0.16))`;
  if (label === "Distanza SMA20") return `${fmt(row.distanceSma20, 1)}%: max(0, min(10, (30 - |Dist|) * 0.25))`;
  return `Punteggio qualita ${row.quality || 0}/5 (AUM, TER, eta fondo)`;
}

function ColumnSelectorModal({ t, visibleColumns, onToggleColumn, onPresetEssential, onPresetAll, onClose }) {
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal columnModal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <div>
            <h2>{t.columnsTitle}</h2>
            <div className="hint">{t.columnsHint}</div>
          </div>
          <button className="button" onClick={onClose}>{t.closeColumns}</button>
        </div>
        <div className="columnActions">
          <button className="button small" onClick={onPresetEssential}>{t.presetEssential}</button>
          <button className="button small" onClick={onPresetAll}>{t.presetAll}</button>
        </div>
        <div className="columnGrid">
          {ALL_COLUMN_KEYS.map((key) => (
            <label key={key} className="columnOption">
              <input
                type="checkbox"
                checked={visibleColumns.includes(key)}
                disabled={key === "name"}
                onChange={() => onToggleColumn(key)}
              />
              <span>{t.columns[key] || key}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

function GuideModal({ t, initialView = "guide", onClose }) {
  const guide = t.guide;
  const [view, setView] = useState(initialView);
  const isMetricDetail = view !== "guide" && view !== "metrics" && !!t.metricDetails[view];

  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal guideModal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <div>
            <h2>{guide.title}</h2>
            <div className="hint">{guide.intro}</div>
          </div>
          <div className="guideHeadActions">
            {view !== "guide" && (
              <button className="button small" onClick={() => setView(isMetricDetail ? "metrics" : "guide")}>
                {isMetricDetail ? guide.backToMetrics : guide.backToGuide}
              </button>
            )}
            <button className="button" onClick={onClose}>{guide.close}</button>
          </div>
        </div>

        {view === "guide" && (
          <>
            <div className="guideBody">
              {guide.sections.map((section, i) => (
                <section key={`${section.title}-${i}`} className="guideSection">
                  <h3>{section.title}</h3>
                  <ul>
                    {section.items.map((item, idx) => (
                      <li key={`${section.title}-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <button type="button" className="button primary" style={{ marginTop: 12 }} onClick={() => setView("metrics")}>
              {guide.metricsButton}
            </button>
          </>
        )}

        {view === "metrics" && (
          <>
            <div className="hint">{guide.metricsIntro}</div>
            <div className="metricGrid">
              {ALL_COLUMN_KEYS.map((key) => (
                <button key={key} type="button" className="metricChip" onClick={() => setView(key)}>
                  {t.columns[key] || key}
                </button>
              ))}
            </div>
          </>
        )}

        {isMetricDetail && (
          <div className="metricDetailCard">
            <h3>{t.columns[view] || view}</h3>
            <p><strong>{guide.metricFormulaLabel}</strong> {t.metricDetails[view].formula}</p>
            <p><strong>{guide.metricPurposeLabel}</strong> {t.metricDetails[view].purpose}</p>
            <p><strong>{guide.metricExampleLabel}</strong> {t.metricDetails[view].example}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProfileSettingsModal({ profile, onChange, onClose }) {
  const labels = {
    trend: "Trend", rsi14: "RSI 14", positive10: "Positivi 10G", positive20: "Positivi 20G", streak: "Serie positiva 20G", distanceSma20: "Distanza SMA20", rvol: "RVOL", volatility20d: "Volatilita 20G", dailyReturn: "Rendimento 1G", threeDayReturn: "Rendimento 3G", weekReturn: "Rendimento 1S", monthReturn: "Rendimento 1M", distance52wHigh: "Distanza massimo 52S", maxDrawdown52w: "Drawdown massimo 52S",
    distanceSma200: "Distanza SMA200", smaCross: "Cross SMA50/SMA200", drawdownFromAth: "Drawdown da ATH", range52wPosition: "Posizione range 52W", year1Return: "Rendimento 1Y", quality: "Qualita fondo",
  };
  const metrics = CUSTOM_METRICS;
  function setMode(mode) {
    onChange(normalizeProfile({ mode, selectedMetrics: mode === "custom" ? profile.selectedMetrics : undefined }));
  }
  function toggleMetric(metric) {
    const current = profile.selectedMetrics || [];
    const selectedMetrics = current.includes(metric) ? current.filter((item) => item !== metric) : [...current, metric];
    onChange(normalizeProfile({ mode: "custom", selectedMetrics }));
  }
  return (
    <div className="modalBackdrop" onMouseDown={onClose}>
      <div className="modal columnModal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modalHead"><div><h2>Impostazioni status</h2><div className="hint">Lo status usa solo le metriche del profilo selezionato.</div></div><button className="button" onClick={onClose}>Chiudi</button></div>
        <div className="tabs">
          <button className={`tab ${profile.mode === "long" ? "active" : ""}`} onClick={() => setMode("long")}>Long term</button>
          <button className={`tab ${profile.mode === "short" ? "active" : ""}`} onClick={() => setMode("short")}>Short term</button>
          <button className={`tab ${profile.mode === "custom" ? "active" : ""}`} onClick={() => setMode("custom")}>Custom</button>
        </div>
        {profile.mode === "custom" && <div className="columnGrid">{metrics.map((metric) => <label key={metric} className="columnOption"><input type="checkbox" checked={profile.selectedMetrics.includes(metric)} onChange={() => toggleMetric(metric)} /><span>{labels[metric]}</span></label>)}</div>}
      </div>
    </div>
  );
}

function GuidedTour({ step, onChange, onClose, lang }) {
  const [position, setPosition] = useState(null);
  const steps = lang === "en" ? [
    { target: "filters", title: "Filters", body: "Search ETFs and narrow by category, size or costs. Watchlist only shows saved tickers." },
    { target: "term", title: "Term", body: "Choose Long, Short or Custom. Each ETF's status uses the selected profile." },
    { target: "actions", title: "Tools", body: "Choose columns, refresh quotes, compare relative strength and analyze the filtered ETFs' seasonality." },
    { target: "table", title: "ETF table", body: "Select a ticker, trend, score or status for details. The star adds or removes it from the watchlist." },
  ] : [
    { target: "filters", title: "Filtri", body: "Cerca ETF e restringi per categoria, dimensione o costi. Solo watchlist mostra esclusivamente i titoli salvati." },
    { target: "term", title: "Term", body: "Scegli Long, Short o Custom. Lo status di ogni ETF usa le metriche del profilo selezionato." },
    { target: "actions", title: "Strumenti", body: "Personalizza le colonne, aggiorna le quotazioni, consulta la rotazione relativa e analizza la stagionalita degli ETF filtrati." },
    { target: "table", title: "Tabella ETF", body: "Clicca ticker, Trend, Score o Status per il dettaglio della riga. La stella aggiunge o rimuove l'ETF dalla watchlist." },
  ];
  const current = steps[step];

  useEffect(() => {
    function placeBubble() {
      const target = document.querySelector(`[data-tour="${current.target}"]`);
      if (!target) return setPosition(null);
      target.scrollIntoView({ block: target.getBoundingClientRect().height > window.innerHeight - 240 ? "start" : "center" });
      const rect = target.getBoundingClientRect();
      const top = Math.max(6, rect.top - 6);
      const left = Math.max(6, rect.left - 6);
      setPosition({
        focus: { top, left, width: Math.max(0, Math.min(window.innerWidth - 6, rect.right + 6) - left), height: Math.max(0, Math.min(window.innerHeight - 6, rect.bottom + 6) - top) },
        top: Math.max(16, Math.min(window.innerHeight - 210, rect.bottom + 14)),
        left: Math.max(16, Math.min(window.innerWidth - 360, rect.left)),
      });
    }
    placeBubble();
    window.addEventListener("resize", placeBubble);
    window.addEventListener("scroll", placeBubble, true);
    return () => {
      window.removeEventListener("resize", placeBubble);
      window.removeEventListener("scroll", placeBubble, true);
    };
  }, [current.target]);

  return (
    <div className="tourLayer" role="dialog" aria-modal="true" aria-label={lang === "it" ? "Tour guidato" : "Guided tour"}>
      {position && <div className="tourFocus" style={position.focus} />}
      {position && <div className="tourBubble" style={{ top: position.top, left: position.left }}><div className="tourCount">{step + 1} / {steps.length}</div><h2>{current.title}</h2><p>{current.body}</p><div className="tourActions"><button className="button small ghost" onClick={onClose}>{lang === "it" ? "Chiudi tour" : "Close tour"}</button><button className="button small primary" onClick={() => step === steps.length - 1 ? onClose() : onChange(step + 1)}>{step === steps.length - 1 ? (lang === "it" ? "Fine" : "Done") : (lang === "it" ? "Avanti" : "Next")}</button></div></div>}
    </div>
  );
}

function CookieConsentModal({ t, onAccept, onReject }) {
  return (
    <div className="modalBackdrop" onMouseDown={onReject}>
      <div className="modal cookieModal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <div>
            <h2>{t.cookieTitle}</h2>
            <div className="hint">{t.cookieBody}</div>
          </div>
        </div>
        <div className="cookieActions">
          <button className="button small primary" onClick={onAccept}>{t.cookieAccept}</button>
          <button className="button small" onClick={onReject}>{t.cookieReject}</button>
        </div>
      </div>
    </div>
  );
}

function scoreTone(value) {
  if (value == null) return "neutral";
  if (value >= 85) return "excellent";
  if (value >= 70) return "good";
  if (value >= 55) return "watch";
  return "weak";
}

function statusTone(statusKey) {
  if (statusKey === "strong_buy") return "strongBuy";
  if (statusKey === "buy") return "buy";
  if (statusKey === "sell") return "sell";
  return "hold";
}
