"use client";

import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { Card } from "../../components/ui/card.js";
import { Table } from "../../components/ui/table.js";
import Navigation from "../navigation.js";
import PortfolioLedger from "./ledger.js";
import { analyzeHoldings, comparePortfolioAllocation, illustrativeScenario, portfolioFromCsv, portfolioToCsv, searchInstruments } from "../../lib/portfolio-configurator.js";
import { parsePositionDraft } from "../../lib/portfolio-draft.js";

const COPY = {
  it: {
    title: "Configuratore di portafoglio",
    intro: "Rifletti sui tuoi obiettivi e controlla la composizione che inserisci. Gli esempi non sono un portafoglio adatto a te, né consigli finanziari o indicazioni di acquisto o vendita.",
    privacy: "Età, risposte e posizioni restano nella memoria di questa pagina: non vengono salvate né inviate al server. Chiudendo o ricaricando la pagina si perdono.",
    profile: "1. Domande per orientarsi", profileHelp: "Rispondi a tutte le domande. Il risultato è uno scenario didattico, non una valutazione di adeguatezza.",
    age: "Età", horizon: "Quando pensi di usare questi soldi?", risk: "Come descrivi la tua tolleranza al rischio?",
    loss: "Se il valore scendesse temporaneamente, quale perdita potresti sopportare senza dover vendere?",
    reserve: "Hai già una riserva separata per imprevisti e spese vicine?", income: "Come descrivi la stabilità delle tue entrate?",
    knowledge: "Quanta esperienza hai con gli investimenti?", objective: "Qual è l'obiettivo prevalente?",
    choose: "Seleziona una risposta", calculate: "Mostra uno scenario", invalidAnswers: "Completa tutte le risposte e inserisci un'età tra 18 e 120 anni.",
    short: "Entro 3 anni", mediumHorizon: "Da 3 a 10 anni", long: "Oltre 10 anni",
    low: "Bassa", mediumRisk: "Media", high: "Alta", small: "Fino al 5%", moderate: "Fino al 20%", large: "Oltre il 20%",
    yes: "Sì", no: "No", unsure: "Non so", stable: "Relativamente stabili", variable: "Variabili", beginner: "Principiante", some: "Qualche esperienza", experienced: "Esperienza significativa",
    growth: "Crescita nel tempo", incomeObjective: "Entrate periodiche", preserve: "Conservazione del capitale",
    noScenario: "Nessuno scenario di investimento viene proposto.", shortReason: "Con un orizzonte breve anche le obbligazioni possono perdere valore: valuta separatamente le esigenze di liquidità.", reserveReason: "Prima di valutare un investimento considera una riserva per imprevisti adeguata alle tue esigenze.",
    scenario: "Esempio puramente illustrativo", cautious: "Prudente", balanced: "Intermedio", dynamic: "Dinamico", equity: "Azioni", bonds: "Obbligazioni",
    scenarioHelp: "La regola è semplificata: rischio basso, perdita massima 5% o obiettivo di conservazione portano all'esempio prudente; rischio alto, perdite oltre 20%, orizzonte oltre 10 anni e crescita portano al dinamico; negli altri casi si mostra l'intermedio. Età, entrate ed esperienza sono spunti da discutere, non modificano le percentuali.",
    scenarioWarning: "Le percentuali sono arbitrarie e non stimano perdite future. Anche la quota obbligazionaria può perdere valore; nessuno scenario garantisce capitale, rendimento o capacità di sostenere le perdite indicate.",
    context: "Considera anche orizzonte, riserva, stabilità delle entrate, debiti, fiscalità, valuta e possibilità di perdite. Per una valutazione personale rivolgiti a un professionista abilitato.",
    positions: "2. Analizza le posizioni", positionsHelp: "Inserisci ticker o ISIN e valore attuale nella stessa valuta; non inserire quantità di quote. Scegli tu l'esposizione prevalente in base alla documentazione del fondo. Per fondi misti o incerti usa «Non so / misto». L'analisi include solo ciò che inserisci.",
    identifier: "Ticker o ISIN", value: "Valore attuale", assetClass: "Esposizione dichiarata", add: "Aggiungi posizione", remove: "Rimuovi", analyze: "Analizza composizione", other: "Altro", unknown: "Non so / misto",
    holdingsError: "Controlla identificativi, valori maggiori di zero ed esposizioni. Non inserire due volte la stessa posizione; gli ISIN devono avere un codice di controllo valido.",
    results: "Composizione dichiarata", weight: "Peso", identified: "Esempio identificato", knownTicker: "Ticker presente nel catalogo (identità e quotazione non verificate)", unknownTicker: "Ticker non presente nel catalogo: verifica identificativo e quotazione", unknownIsin: "ISIN valido, ma non presente nel piccolo elenco locale: verifica il fondo e la borsa",
    checks: "Aspetti da controllare", concentration: "Una posizione supera il 40% del totale inserito: controlla il rischio di concentrazione.", equityOnly: "Hai indicato solo azioni: valuta se questa esposizione corrisponde alla tua tolleranza alle perdite.", bondsOnly: "Hai indicato solo obbligazioni: controlla emittenti, scadenze, credito e rischio cambio.", unknownClass: "La composizione include esposizioni sconosciute o miste: la ripartizione non descrive gli investimenti sottostanti.",     partial: "I pesi dipendono solo dai valori inseriti, non verificati e nella stessa valuta. I duplicati tra identificativi diversi sono rilevati solo per i tre esempi riconosciuti. Non conosciamo altri conti, liquidità, debiti o patrimonio.",
    overlap: "Non è disponibile la composizione dei fondi: non possiamo calcolare la sovrapposizione, verificare la diversificazione effettiva o stabilire quali ETF siano migliori.",
    possibleOverlap: "Tra gli esempi inseriti, VWCE include anche mercati emergenti ed EIMI si concentra su di essi: controlla l'eventuale sovrapposizione.",
    studyBonds: "Per studiare un'esposizione obbligazionaria diversa dalle azioni, un esempio da confrontare è AGGH.MI; può perdere valore e non è necessariamente adatto a te.",
    studyEquities: "Per studiare un'esposizione azionaria globale, un esempio da confrontare è VWCE.MI; può perdere valore e non è necessariamente adatto a te.",
    scenarioComparison: (actual, example) => `La quota azionaria dichiarata è ${actual}, contro ${example}% nell'esempio didattico scelto. La differenza non è un'indicazione di ribilanciamento.`,
    compare: "Per confrontare ETF verifica indice e titoli sottostanti, TER, replica, distribuzione, dimensione, spread, liquidità, rischio cambio, fiscalità e documenti ufficiali. Prodotti con nomi diversi possono sovrapporsi.",
    examples: "Esempi da studiare, non suggerimenti di acquisto", examplesHelp: "Tre esempi nel catalogo, non una selezione personalizzata. L'elenco ISIN locale riconosce solo questi tre fondi; un ISIN può avere più quotazioni, quindi il ticker mostrato è soltanto un esempio su Borsa Italiana.",
    world: "VWCE.MI: azioni globali (include mercati emergenti).", bondExample: "AGGH.MI: obbligazioni globali investment grade, con copertura verso EUR.", emerging: "EIMI.MI: azioni dei mercati emergenti; può sovrapporsi a un fondo azionario globale.",
    sources: "Schede ufficiali", unverified: "Le esposizioni inserite non sono verificate automaticamente.",
  },
  en: {
    title: "Portfolio configurator",
    intro: "Reflect on your objectives and review the composition you enter. Examples are not a suitable portfolio for you, financial advice, or instructions to buy or sell.",
    privacy: "Age, answers and positions stay in this page's memory: they are not saved or sent to the server. They are lost when you close or reload the page.",
    profile: "1. Questions to consider", profileHelp: "Answer every question. The result is an educational example, not a suitability assessment.",
    age: "Age", horizon: "When might you need this money?", risk: "How would you describe your risk tolerance?",
    loss: "If the value fell temporarily, what loss could you bear without having to sell?",
    reserve: "Do you already have a separate reserve for emergencies and near-term expenses?", income: "How stable is your income?",
    knowledge: "How much investment experience do you have?", objective: "What is your main objective?",
    choose: "Select an answer", calculate: "Show an example", invalidAnswers: "Complete every answer and enter an age between 18 and 120.",
    short: "Within 3 years", mediumHorizon: "3 to 10 years", long: "Over 10 years",
    low: "Low", mediumRisk: "Medium", high: "High", small: "Up to 5%", moderate: "Up to 20%", large: "Over 20%",
    yes: "Yes", no: "No", unsure: "Not sure", stable: "Relatively stable", variable: "Variable", beginner: "Beginner", some: "Some experience", experienced: "Significant experience",
    growth: "Long-term growth", incomeObjective: "Periodic income", preserve: "Capital preservation",
    noScenario: "No investment example is shown.", shortReason: "With a short horizon even bonds can lose value: consider liquidity needs separately.", reserveReason: "Before considering an investment, consider an emergency reserve suited to your needs.",
    scenario: "Purely illustrative example", cautious: "Cautious", balanced: "Balanced", dynamic: "Dynamic", equity: "Equities", bonds: "Bonds",
    scenarioHelp: "The simplified rule shows the cautious example for low risk, a 5% maximum loss or capital preservation; the dynamic example for high risk, losses over 20%, a horizon over 10 years and growth; otherwise it shows the balanced example. Age, income and experience are discussion points and do not change the percentages.",
    scenarioWarning: "The percentages are arbitrary and do not estimate future losses. Bonds can also lose value; no example guarantees capital, returns or the ability to bear the indicated losses.",
    context: "Also consider your horizon, reserve, income stability, debts, taxes, currency and potential losses. Consult a qualified professional for a personal assessment.",
    positions: "2. Analyze positions", positionsHelp: "Enter a ticker or ISIN and current value in the same currency, not units. Choose the main exposure yourself from fund documentation. For mixed or uncertain funds choose “Unknown / mixed”. Only entered positions are analyzed.",
    identifier: "Ticker or ISIN", value: "Current value", assetClass: "Declared exposure", add: "Add position", remove: "Remove", analyze: "Analyze composition", other: "Other", unknown: "Unknown / mixed",
    holdingsError: "Check identifiers, positive values and exposures. Do not enter the same position twice; ISINs must have a valid check digit.",
    results: "Declared composition", weight: "Weight", identified: "Example identified", knownTicker: "Ticker in catalog (identity and listing not verified)", unknownTicker: "Ticker not in catalog: check the identifier and exchange", unknownIsin: "Valid ISIN, but not in the small local list: check the fund and exchange",
    checks: "Points to check", concentration: "One position exceeds 40% of the entered total: check concentration risk.", equityOnly: "You entered equities only: consider whether this exposure matches your ability to bear losses.", bondsOnly: "You entered bonds only: review issuers, maturities, credit and currency risk.", unknownClass: "Some exposures are unknown or mixed: this breakdown does not describe the underlying investments.", partial: "Weights use only your unverified entries, in the same currency. Duplicates across different identifiers are detected only for the three recognized examples. Other accounts, cash, debts and wealth are unknown.",
    overlap: "Fund holdings are unavailable: we cannot calculate overlap, verify actual diversification or determine which ETFs are best.",
    possibleOverlap: "Among the examples entered, VWCE includes emerging markets and EIMI focuses on them: check for overlap.",
    studyBonds: "To study a bond exposure distinct from equities, AGGH.MI is one example to compare; it can lose value and is not necessarily suitable for you.",
    studyEquities: "To study global equity exposure, VWCE.MI is one example to compare; it can lose value and is not necessarily suitable for you.",
    scenarioComparison: (actual, example) => `Declared equity exposure is ${actual}, compared with ${example}% in the illustrative example. This difference is not a rebalancing instruction.`,
    compare: "To compare ETFs, check their index and holdings, TER, replication, distribution policy, size, spread, liquidity, currency risk, taxes and official documents. Funds with different names may overlap.",
    examples: "Examples to research, not purchase suggestions", examplesHelp: "Three catalog examples, not a personalized selection. The local ISIN list recognizes only these three funds; an ISIN may have several listings, so the ticker shown is only an example on Borsa Italiana.",
    world: "VWCE.MI: global equities (including emerging markets).", bondExample: "AGGH.MI: global investment-grade bonds, hedged to EUR.", emerging: "EIMI.MI: emerging-market equities; may overlap a global equity fund.",
    sources: "Official fund information", unverified: "Entered exposures are not verified automatically.",
  },
};

const EXTRA = {
  it: {
    privacy: "Risposte, valori e operazioni restano nella memoria della pagina e non vengono inviati al server. Ricaricando la pagina si perdono, salvo esportazione. Per calcolare l'andamento, solo su richiesta, i ticker del registro vengono inviati al server e a Yahoo.",
    time: "Tempo e obiettivo", riskGroup: "Rischio", finances: "Situazione finanziaria",
    small: "Fino al 5%: 10.000 € diventano 9.500 €", moderate: "Fino al 20%: 10.000 € diventano 8.000 €", large: "Oltre il 20%: meno di 8.000 € su 10.000 €",
    explanation: "Perché questo esempio", warnings: "Aspetti da considerare",
    low_risk: "Hai indicato una tolleranza al rischio bassa.", small_loss: "Hai indicato una perdita sopportabile fino al 5%.", preservation: "Hai indicato la conservazione del capitale.",
    dynamic_conditions: "Hai indicato rischio alto, perdite oltre il 20%, orizzonte oltre 10 anni e crescita.", balanced_default: "Le risposte non soddisfano le condizioni degli altri due esempi.",
    short_high: "Hai indicato rischio alto per denaro che potrebbe servirti entro tre anni.", no_reserve: "Hai indicato di non avere una riserva separata per gli imprevisti.", uncertain_reserve: "Non sai se disponi di una riserva separata.", risk_loss: "Hai indicato rischio alto ma una perdita sopportabile limitata al 5%.",
    lookup: "Cerca per nome, ticker o ISIN", lookupHelp: "Ricerca locale e parziale, basata su un'istantanea non aggiornata in tempo reale. Le proposte, incluse le esposizioni, sono indicative: verifica e modifica i campi. Puoi inserire manualmente ticker e ISIN non presenti.",
    noMatches: "Nessuna proposta locale. Puoi inserire un ticker o ISIN manualmente.", name: "Nome del fondo (facoltativo)", cash: "Liquidità", ter: "TER annuo % (facoltativo)", currency: "Valuta prevalente dichiarata (es. USD)",
    metadataError: "Controlla anche il TER (0–100%) e la valuta (tre lettere, es. EUR).",
    comparison: "Scenario e composizione a confronto", example: "Esempio", actual: "Composizione inserita", difference: "Differenza (punti percentuali)", comparisonHelp: "Differenza = composizione inserita meno esempio. È una descrizione, non un'indicazione di acquisto, vendita o ribilanciamento. Le quote miste restano sconosciute.",
    waiting: "Completa il questionario e analizza le posizioni per vedere il confronto. Non viene mostrato se lo scenario è sospeso.",
    largest: "Posizione maggiore", terAverage: "TER medio ponderato sulle posizioni con TER dichiarato", coverage: "Copertura", notAvailable: "Non disponibile", currencies: "Valuta prevalente dichiarata per posizione", currencyHelp: "I pesi non sono una scomposizione delle valute sottostanti: la valuta di quotazione non coincide necessariamente con l'esposizione valutaria. Le posizioni miste o non indicate restano sconosciute.",
    csvExport: "Esporta CSV", csvImport: "Importa CSV", csvHelp: "Il CSV contiene solo le posizioni e resta sul tuo dispositivo. L'importazione sostituisce le posizioni correnti dopo la validazione.", csvConfirm: "Sostituire tutte le posizioni attuali con quelle del CSV?", csvInvalid: "Importazione non riuscita: controlla formato, dati e dimensione del file (massimo 100 KB e 30 posizioni). Nessuna posizione è stata sostituita.", csvSuccess: "Posizioni importate. Analizza la composizione per aggiornare i risultati.", csvExportError: "Esportazione non riuscita: completa e verifica tutte le posizioni.",
    partial: "I pesi riguardano solo i valori inseriti, non verificati e nella stessa valuta. I duplicati tra identificativi diversi sono rilevati solo per le classi di fondi riconosciute localmente. Altri conti, debiti e patrimonio non sono noti.",
    examplesHelp: "Esempi da approfondire, non una selezione personalizzata. L'elenco locale degli ISIN è limitato e una classe può avere diverse quotazioni.",
  },
  en: {
    privacy: "Answers, values and transactions stay in page memory and are not sent to the server. They are lost on reload unless exported. To calculate performance, ledger tickers are sent to the server and Yahoo only on request.",
    time: "Time and objective", riskGroup: "Risk", finances: "Financial situation",
    small: "Up to 5%: €10,000 becomes €9,500", moderate: "Up to 20%: €10,000 becomes €8,000", large: "Over 20%: less than €8,000 from €10,000",
    explanation: "Why this example", warnings: "Things to consider",
    low_risk: "You selected low risk tolerance.", small_loss: "You selected a tolerable loss of up to 5%.", preservation: "You selected capital preservation.",
    dynamic_conditions: "You selected high risk, losses over 20%, a horizon over 10 years and growth.", balanced_default: "Your answers do not meet the conditions for the other two examples.",
    short_high: "You selected high risk for money you might need within three years.", no_reserve: "You indicated you do not have a separate emergency reserve.", uncertain_reserve: "You are unsure whether you have a separate reserve.", risk_loss: "You selected high risk but a tolerable loss limited to 5%.",
    lookup: "Search by name, ticker or ISIN", lookupHelp: "Local, partial search based on a snapshot that is not updated in real time. Suggestions, including exposures, are indicative: check and edit them. You can manually enter a ticker or ISIN that is not listed.",
    noMatches: "No local suggestions. You can enter a ticker or ISIN manually.", name: "Fund name (optional)", cash: "Cash", ter: "Annual TER % (optional)", currency: "Declared main currency (e.g. USD)",
    metadataError: "Also check TER (0–100%) and currency (three letters, e.g. EUR).",
    comparison: "Example and holdings compared", example: "Example", actual: "Entered holdings", difference: "Difference (percentage points)", comparisonHelp: "Difference = entered holdings minus example. This is descriptive, not an instruction to buy, sell or rebalance. Mixed positions remain unknown.",
    waiting: "Complete the questionnaire and analyze your positions to see the comparison. It is not shown when the example is withheld.",
    largest: "Largest position", terAverage: "Weighted average TER for positions with declared TER", coverage: "Coverage", notAvailable: "Not available", currencies: "Declared main currency by position", currencyHelp: "Weights are not a breakdown of underlying currency exposure: trading currency does not necessarily equal exposure. Mixed or unspecified positions remain unknown.",
    csvExport: "Export CSV", csvImport: "Import CSV", csvHelp: "The CSV contains positions only and stays on your device. Import replaces current positions after validation.", csvConfirm: "Replace all current positions with those from the CSV?", csvInvalid: "Import failed: check file format, data and size (maximum 100 KB and 30 positions). No positions were replaced.", csvSuccess: "Positions imported. Analyze the holdings to refresh the results.", csvExportError: "Export failed: complete and check every position.",
    partial: "Weights use only your unverified entries, in the same currency. Duplicate identifiers are detected only for locally recognized share classes. Other accounts, debts and wealth are unknown.",
    examplesHelp: "Examples to research, not a personalized selection. The local ISIN list is limited and a share class may have several listings.",
  },
};

const fields = [
  ["horizon", [["short", "short"], ["medium", "mediumHorizon"], ["long", "long"]]],
  ["risk", [["low", "low"], ["medium", "mediumRisk"], ["high", "high"]]],
  ["loss", [["small", "small"], ["moderate", "moderate"], ["large", "large"]]],
  ["reserve", [["yes", "yes"], ["no", "no"], ["unsure", "unsure"]]],
  ["income", [["stable", "stable"], ["variable", "variable"], ["unsure", "unsure"]]],
  ["knowledge", [["beginner", "beginner"], ["some", "some"], ["experienced", "experienced"]]],
  ["objective", [["growth", "growth"], ["income", "incomeObjective"], ["preserve", "preserve"]]],
];
const emptyAnswers = { age: "", horizon: "", risk: "", loss: "", reserve: "", income: "", knowledge: "", objective: "" };
const emptyHolding = () => ({ identifier: "", name: "", value: "", assetClass: "", ter: "", currency: "" });
const scenarioEquity = { cautious: 20, balanced: 60, dynamic: 80 };
const assetClasses = ["equity", "bonds", "cash", "other", "unknown"];
const formatPercent = (value) => `${value.toFixed(1)}%`;

export default function PortfolioPage() {
  const [lang, setLang] = useState("it");
  const [storageError, setStorageError] = useState("");
  const [answers, setAnswers] = useState(emptyAnswers);
  const [scenario, setScenario] = useState(null);
  const [profileError, setProfileError] = useState(false);
  const [holdings, setHoldings] = useState([emptyHolding()]);
  const [analysis, setAnalysis] = useState(null);
  const [holdingsError, setHoldingsError] = useState(false);
  const [activeLookup, setActiveLookup] = useState(null);
  const [transferMessage, setTransferMessage] = useState(null);
  const [savedHoldings, setSavedHoldings] = useState(() => JSON.stringify([emptyHolding()]));
  const [draftMessage, setDraftMessage] = useState("");
  const [ledgerDirty, setLedgerDirty] = useState(false);
  const t = COPY[lang];
  const x = EXTRA[lang];
  const suggestions = activeLookup !== null && holdings[activeLookup]?.identifier.trim().length >= 2 ? searchInstruments(holdings[activeLookup].identifier) : [];

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ui-lang");
      if (saved === "it" || saved === "en") setLang(saved);
    } catch (error) {
      setStorageError(error.message || String(error));
    }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    const changed = Object.values(answers).some(Boolean) || JSON.stringify(holdings) !== savedHoldings || ledgerDirty;
    if (!changed) return;
    const beforeUnload = (event) => { event.preventDefault(); event.returnValue = ""; };
    const onLink = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.search === window.location.search) return;
      if (!window.confirm(lang === "it" ? "Ci sono modifiche non salvate nel portafoglio. Uscire comunque?" : "There are unsaved portfolio changes. Leave anyway?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onLink, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", onLink, true); };
  }, [answers, holdings, savedHoldings, ledgerDirty, lang]);

  function positionDraft(action) {
    const key = "portfolio-positions-draft-v1";
    try {
      if (action === "save") {
        const text = JSON.stringify({ version: 1, holdings });
        parsePositionDraft(text);
        localStorage.setItem(key, text);
        setSavedHoldings(JSON.stringify(holdings));
      } else if (action === "restore") {
        const text = localStorage.getItem(key);
        if (!text) throw new Error(lang === "it" ? "Nessuna bozza salvata" : "No saved draft");
        const restored = parsePositionDraft(text);
        if (JSON.stringify(holdings) !== savedHoldings && !window.confirm(lang === "it" ? "Sostituire le posizioni non salvate?" : "Replace unsaved positions?")) return;
        setHoldings(restored);
        setSavedHoldings(JSON.stringify(restored));
        setAnalysis(null);
      } else {
        if (!window.confirm(lang === "it" ? "Eliminare la bozza delle posizioni da questo browser?" : "Delete the position draft from this browser?")) return;
        localStorage.removeItem(key);
        setSavedHoldings(JSON.stringify([emptyHolding()]));
      }
      setDraftMessage({ error: false, text: lang === "it" ? "Operazione sulla bozza completata." : "Draft operation completed." });
    } catch (error) {
      setDraftMessage({ error: true, text: `${lang === "it" ? "Bozza non disponibile" : "Draft unavailable"}: ${error.message}` });
    }
  }

  function updateAnswer(key, value) {
    setAnswers((current) => ({ ...current, [key]: value }));
    setScenario(null);
    setProfileError(false);
  }

  function showScenario(event) {
    event.preventDefault();
    try {
      setScenario(illustrativeScenario({ ...answers, age: Number(answers.age) }));
      setProfileError(false);
    } catch {
      setScenario(null);
      setProfileError(true);
    }
  }

  function updateHolding(index, key, value) {
    setHoldings((current) => current.map((item, i) => i === index ? { ...item, ...(key === "identifier" ? { name: "", assetClass: "" } : {}), [key]: value } : item));
    setAnalysis(null);
    setHoldingsError(false);
  }

  function selectInstrument(index, instrument) {
    setHoldings((current) => current.map((item, i) => i === index ? {
      ...item, identifier: instrument.ticker, name: instrument.name, assetClass: instrument.assetClass || item.assetClass,
    } : item));
    setActiveLookup(null);
    setAnalysis(null);
    setHoldingsError(false);
  }

  function exportCsv() {
    try {
      const csv = portfolioToCsv(holdings);
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "portafoglio.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setTransferMessage(null);
    } catch {
      setTransferMessage({ error: true, key: "csvExportError" });
    }
  }

  async function importCsv(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error("size");
      const imported = portfolioFromCsv(await file.text());
      if (holdings.some((item) => Object.values(item).some((value) => String(value).trim())) && !window.confirm(x.csvConfirm)) return;
      setHoldings(imported);
      setAnalysis(null);
      setHoldingsError(false);
      setActiveLookup(null);
      setTransferMessage({ error: false, key: "csvSuccess" });
    } catch {
      setTransferMessage({ error: true, key: "csvInvalid" });
    }
  }

  function analyze(event) {
    event.preventDefault();
    try {
      setAnalysis(analyzeHoldings(holdings.map((item) => ({ ...item, value: Number(item.value) }))));
      setHoldingsError(false);
    } catch {
      setAnalysis(null);
      setHoldingsError(true);
    }
  }

  return <main className="page portfolioPage">
    <Navigation lang={lang} active="portfolio" />
    <h1 className="title">{t.title}</h1>
    <p className="subtitle">{t.intro}</p>
    <p className="seasonResearchNotice">{lang === "it" ? "Risposte, posizioni e operazioni restano nel browser. Per conservarle puoi salvare volontariamente le posizioni e il registro su questo dispositivo o esportarli; le risposte al questionario non vengono salvate. Le bozze locali sono leggibili da chi ha accesso al browser. Per i calcoli richiesti sono inviati solo i ticker." : "Answers, positions and transactions stay in the browser. You may explicitly save positions and the ledger on this device or export them; questionnaire answers are not saved. Local drafts can be read by anyone with access to this browser. Only tickers are sent for requested calculations."}</p>
    {storageError && <p className="error" role="alert">{lang === "it" ? "Impossibile leggere la lingua salvata" : "Could not read the saved language"}: {storageError}</p>}
    <Card as="section" className="portfolioSection" aria-labelledby="profile-title">
      <h2 id="profile-title">{t.profile}</h2><p>{t.profileHelp}</p>
      <form onSubmit={showScenario} className="portfolioForm">
        {[["time", ["horizon", "objective"]], ["riskGroup", ["risk", "loss"]], ["finances", ["reserve", "income", "knowledge"]]].map(([group, keys]) =>
          <fieldset className="portfolioFieldset" key={group}><legend>{x[group]}</legend>
            <div className="portfolioFieldGrid">
              {group === "time" && <label>{t.age}<input type="number" min="18" max="120" step="1" required value={answers.age} onChange={(event) => updateAnswer("age", event.target.value)} /></label>}
              {fields.filter(([key]) => keys.includes(key)).map(([key, options]) => <label key={key}>{t[key]}<select required value={answers[key]} onChange={(event) => updateAnswer(key, event.target.value)}>
                <option value="">{t.choose}</option>{options.map(([value, label]) => <option key={value} value={value}>{x[label] || t[label]}</option>)}
              </select></label>)}
            </div>
          </fieldset>)}
        <div><Button className="button primary" type="submit">{t.calculate}</Button></div>
      </form>
      {profileError && <p className="error" role="alert">{t.invalidAnswers}</p>}
      {scenario && <div className="portfolioResult" role="status">
        {scenario.reason ? <><h3>{t.noScenario}</h3><p>{scenario.reason === "short" ? t.shortReason : t.reserveReason}</p></> : <>
          <h3>{t.scenario}: {t[scenario.scenario]}</h3>
          <p><strong>{t.equity}: {scenarioEquity[scenario.scenario]}% · {t.bonds}: {100 - scenarioEquity[scenario.scenario]}%</strong></p>
          <p><strong>{x.explanation}:</strong> {scenario.drivers.map((key) => x[key]).join(" ")}</p>
          <p>{t.scenarioHelp}</p><p>{t.scenarioWarning}</p>
        </>}
        {scenario.warnings.length > 0 && <><strong>{x.warnings}</strong><ul>{scenario.warnings.map((key) => <li key={key}>{x[key]}</li>)}</ul></>}
        <p>{t.context}</p>
      </div>}
    </Card>
    <Card as="section" className="portfolioSection" aria-labelledby="positions-title">
      <h2 id="positions-title">{t.positions}</h2><p>{t.positionsHelp}</p>
      <p>{x.lookupHelp}</p>
      <form onSubmit={analyze}>
        {holdings.map((item, index) => <div className="portfolioHolding" key={index}>
          <div className="portfolioLookup" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setActiveLookup(null); }}><label>{x.lookup} {index + 1}<input required maxLength={200} autoComplete="off" value={item.identifier} onFocus={() => setActiveLookup(index)} onChange={(event) => { updateHolding(index, "identifier", event.target.value); setActiveLookup(index); }} /></label>
            {activeLookup === index && item.identifier.trim().length >= 2 && <div className="portfolioSuggestions">
              {suggestions.length ? suggestions.map((instrument) => <button type="button" key={instrument.ticker} onClick={() => selectInstrument(index, instrument)}>
                <strong>{instrument.ticker}</strong>{instrument.name && ` · ${instrument.name}`}{instrument.isin && ` · ${instrument.isin}`}
              </button>) : <span>{x.noMatches}</span>}
            </div>}
          </div>
          <label>{x.name}<input maxLength={200} value={item.name} onChange={(event) => updateHolding(index, "name", event.target.value)} /></label>
          <label>{t.value} {index + 1}<input required type="number" min="0.01" step="any" value={item.value} onChange={(event) => updateHolding(index, "value", event.target.value)} /></label>
          <label>{t.assetClass} {index + 1}<select required value={item.assetClass} onChange={(event) => updateHolding(index, "assetClass", event.target.value)}>
            <option value="">{t.choose}</option>{assetClasses.map((key) => <option key={key} value={key}>{x[key] || t[key]}</option>)}
          </select></label>
          <label>{x.ter}<input type="number" min="0" max="100" step="any" value={item.ter} onChange={(event) => updateHolding(index, "ter", event.target.value)} /></label>
          <label>{x.currency}<input maxLength={3} value={item.currency} onChange={(event) => updateHolding(index, "currency", event.target.value.toUpperCase())} /></label>
          {holdings.length > 1 && <button className="button" type="button" aria-label={`${t.remove} ${index + 1}`} onClick={() => { setHoldings((current) => current.filter((_, i) => i !== index)); setAnalysis(null); setHoldingsError(false); }}>{t.remove}</button>}
        </div>)}
        <div className="portfolioActions">
          <button className="button" type="button" disabled={holdings.length >= 30} onClick={() => { setHoldings((current) => [...current, emptyHolding()]); setAnalysis(null); }}>{t.add}</button>
          <Button className="button primary" type="submit">{t.analyze}</Button>
        </div>
      </form>
      <p>{x.csvHelp}</p>
      <p>{lang === "it" ? "Bozza locale facoltativa delle posizioni, anche incomplete; non include il questionario." : "Optional local position draft, including incomplete entries; it excludes the questionnaire."}</p>
      <div className="portfolioActions">
        <button className="button" type="button" onClick={() => positionDraft("save")}>{lang === "it" ? "Salva bozza posizioni" : "Save position draft"}</button>
        <button className="button" type="button" onClick={() => positionDraft("restore")}>{lang === "it" ? "Ripristina bozza" : "Restore draft"}</button>
        <button className="button" type="button" onClick={() => positionDraft("delete")}>{lang === "it" ? "Elimina bozza" : "Delete draft"}</button>
      </div>
      {draftMessage && <p className={draftMessage.error ? "error" : ""} role={draftMessage.error ? "alert" : "status"}>{draftMessage.text}</p>}
      <div className="portfolioActions">
        <button className="button" type="button" onClick={exportCsv}>{x.csvExport}</button>
        <label className="button portfolioImport">{x.csvImport}<input type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
      </div>
      {transferMessage && <p className={transferMessage.error ? "error" : ""} role={transferMessage.error ? "alert" : "status"}>{x[transferMessage.key]}</p>}
      {holdingsError && <p className="error" role="alert">{t.holdingsError} {x.metadataError}</p>}
      {analysis && <div className="portfolioResult" role="status">
        <h3>{t.results}</h3>
        <ul>{assetClasses.filter((key) => analysis.allocation[key] > 0).map((key) => <li key={key}>{x[key] || t[key]}: <strong>{formatPercent(analysis.allocation[key])}</strong></li>)}</ul>
        <ul>{analysis.positions.map((position) => <li key={position.identity}><strong>{position.id}</strong>{position.name && ` · ${position.name}`} · {t.weight}: {formatPercent(position.weight)} · {position.fund ? <>{t.identified}: <a href={position.fund.source} target="_blank" rel="noreferrer">{position.fund.ticker}</a></> : position.isin ? t.unknownIsin : position.inCatalog ? t.knownTicker : t.unknownTicker}</li>)}</ul>
        <h3>{x.comparison}</h3>
        {scenario?.scenario ? <>
          <p>{x.comparisonHelp}</p>
          <div className="portfolioBars">
            {[["example", "example"], ["actual", "actual"]].map(([label, property]) => <div key={label}>
              <strong>{x[label]}</strong>
              <div className="portfolioBar" aria-hidden="true">{comparePortfolioAllocation(analysis, scenarioEquity[scenario.scenario]).map((row) =>
                <span key={row.key} className={`portfolioBar-${row.key}`} style={{ width: `${row[property]}%` }} />)}</div>
            </div>)}
          </div>
          <div className="portfolioTableWrap"><Table className="portfolioTable">
            <thead><tr><th>{t.assetClass}</th><th>{x.example}</th><th>{x.actual}</th><th>{x.difference}</th></tr></thead>
            <tbody>{comparePortfolioAllocation(analysis, scenarioEquity[scenario.scenario]).map((row) => <tr key={row.key}><th scope="row"><span aria-hidden="true" className={`portfolioLegend portfolioBar-${row.key}`} />{x[row.key] || t[row.key]}</th><td>{formatPercent(row.example)}</td><td>{formatPercent(row.actual)}</td><td>{row.difference > 0 ? "+" : ""}{row.difference.toFixed(1)} pp</td></tr>)}</tbody>
          </Table></div>
        </> : <p>{x.waiting}</p>}
        <h3>{x.largest}: {formatPercent(analysis.largest)}</h3>
        <p>{x.terAverage}: <strong>{analysis.ter.average == null ? x.notAvailable : formatPercent(analysis.ter.average)}</strong> · {x.coverage}: {formatPercent(analysis.ter.coverage)}</p>
        <h3>{x.currencies}</h3><p>{x.currencyHelp}</p>
        <ul>{Object.entries(analysis.currencies).map(([currency, weight]) => <li key={currency}>{currency === "unknown" ? t.unknown : currency}: {formatPercent(weight)}</li>)}</ul>
        <h3>{t.checks}</h3>
        <ul>
          {analysis.positions.some((position) => position.weight > 40) && <li>{t.concentration}</li>}
          {analysis.positions.every((position) => position.assetClass === "equity") && <li>{t.equityOnly}</li>}
          {analysis.positions.every((position) => position.assetClass === "bonds") && <li>{t.bondsOnly}</li>}
          {analysis.allocation.unknown > 0 && <li>{t.unknownClass}</li>}
          {analysis.positions.some((position) => position.fund?.key === "world") && analysis.positions.some((position) => position.fund?.key === "emerging") && <li>{t.possibleOverlap}</li>}
          <li>{x.partial}</li><li>{t.overlap}</li><li>{t.compare}</li>
        </ul>
        <p>{t.unverified}</p>
      </div>}
    </Card>
    <PortfolioLedger lang={lang} onDirtyChange={setLedgerDirty} />
    <details className="portfolioSection">
      <summary><strong>{t.examples}</strong></summary><p>{x.examplesHelp}</p>
      <ul><li>{t.world}</li><li>{t.bondExample}</li><li>{t.emerging}</li></ul>
      <p>{t.sources}: <a href="https://www.borsaitaliana.it/borsa/etf/dettaglio.html?isin=IE00BK5BQT80" target="_blank" rel="noreferrer">VWCE</a> · <a href="https://www.blackrock.com/lu/professionals/en/products/291770" target="_blank" rel="noreferrer">AGGH</a> · <a href="https://www.ishares.com/it/investitori-privati/it/prodotti/264659/ishares-core-msci-em-imi-ucits-etf" target="_blank" rel="noreferrer">EIMI</a>.</p>
    </details>
  </main>;
}
