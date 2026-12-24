"use client";

import { useEffect, useState } from "react";
import Navigation from "../navigation.js";
import { analyzeHoldings, illustrativeScenario } from "../../lib/portfolio-configurator.js";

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
const emptyHolding = () => ({ identifier: "", value: "", assetClass: "" });
const scenarioEquity = { cautious: 20, balanced: 60, dynamic: 80 };
const assetClasses = ["equity", "bonds", "other", "unknown"];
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
  const t = COPY[lang];

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ui-lang");
      if (saved === "it" || saved === "en") setLang(saved);
    } catch (error) {
      setStorageError(error.message || String(error));
    }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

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
    setHoldings((current) => current.map((item, i) => i === index ? { ...item, [key]: value } : item));
    setAnalysis(null);
    setHoldingsError(false);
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
    <p className="seasonResearchNotice">{t.privacy}</p>
    {storageError && <p className="error" role="alert">{lang === "it" ? "Impossibile leggere la lingua salvata" : "Could not read the saved language"}: {storageError}</p>}
    <section className="portfolioSection" aria-labelledby="profile-title">
      <h2 id="profile-title">{t.profile}</h2><p>{t.profileHelp}</p>
      <form onSubmit={showScenario} className="portfolioForm">
        <label>{t.age}<input type="number" min="18" max="120" step="1" required value={answers.age} onChange={(event) => updateAnswer("age", event.target.value)} /></label>
        {fields.map(([key, options]) => <label key={key}>{t[key]}<select required value={answers[key]} onChange={(event) => updateAnswer(key, event.target.value)}>
          <option value="">{t.choose}</option>{options.map(([value, label]) => <option key={value} value={value}>{t[label]}</option>)}
        </select></label>)}
        <div><button className="button primary" type="submit">{t.calculate}</button></div>
      </form>
      {profileError && <p className="error" role="alert">{t.invalidAnswers}</p>}
      {scenario && <div className="portfolioResult" role="status">
        {scenario.reason ? <><h3>{t.noScenario}</h3><p>{scenario.reason === "short" ? t.shortReason : t.reserveReason}</p></> : <>
          <h3>{t.scenario}: {t[scenario.scenario]}</h3>
          <p><strong>{t.equity}: {scenarioEquity[scenario.scenario]}% · {t.bonds}: {100 - scenarioEquity[scenario.scenario]}%</strong></p>
          <p>{t.scenarioHelp}</p><p>{t.scenarioWarning}</p>
        </>}
        <p>{t.context}</p>
      </div>}
    </section>
    <section className="portfolioSection" aria-labelledby="positions-title">
      <h2 id="positions-title">{t.positions}</h2><p>{t.positionsHelp}</p>
      <form onSubmit={analyze}>
        {holdings.map((item, index) => <div className="portfolioHolding" key={index}>
          <label>{t.identifier} {index + 1}<input required maxLength={20} autoComplete="off" value={item.identifier} onChange={(event) => updateHolding(index, "identifier", event.target.value)} /></label>
          <label>{t.value} {index + 1}<input required type="number" min="0.01" step="any" value={item.value} onChange={(event) => updateHolding(index, "value", event.target.value)} /></label>
          <label>{t.assetClass} {index + 1}<select required value={item.assetClass} onChange={(event) => updateHolding(index, "assetClass", event.target.value)}>
            <option value="">{t.choose}</option>{assetClasses.map((key) => <option key={key} value={key}>{t[key]}</option>)}
          </select></label>
          {holdings.length > 1 && <button className="button" type="button" aria-label={`${t.remove} ${index + 1}`} onClick={() => { setHoldings((current) => current.filter((_, i) => i !== index)); setAnalysis(null); setHoldingsError(false); }}>{t.remove}</button>}
        </div>)}
        <div className="portfolioActions">
          <button className="button" type="button" disabled={holdings.length >= 30} onClick={() => { setHoldings((current) => [...current, emptyHolding()]); setAnalysis(null); }}>{t.add}</button>
          <button className="button primary" type="submit">{t.analyze}</button>
        </div>
      </form>
      {holdingsError && <p className="error" role="alert">{t.holdingsError}</p>}
      {analysis && <div className="portfolioResult" role="status">
        <h3>{t.results}</h3>
        <ul>{assetClasses.filter((key) => analysis.allocation[key] > 0).map((key) => <li key={key}>{t[key]}: <strong>{formatPercent(analysis.allocation[key])}</strong></li>)}</ul>
        <ul>{analysis.positions.map((position) => <li key={position.identity}><strong>{position.id}</strong> · {t.weight}: {formatPercent(position.weight)} · {position.fund ? `${t.identified}: ${position.fund.ticker}` : position.isin ? t.unknownIsin : position.inCatalog ? t.knownTicker : t.unknownTicker}</li>)}</ul>
        <h3>{t.checks}</h3>
        <ul>
          {analysis.positions.some((position) => position.weight > 40) && <li>{t.concentration}</li>}
          {analysis.positions.every((position) => position.assetClass === "equity") && <><li>{t.equityOnly}</li><li>{t.studyBonds}</li></>}
          {analysis.positions.every((position) => position.assetClass === "bonds") && <><li>{t.bondsOnly}</li><li>{t.studyEquities}</li></>}
          {analysis.allocation.unknown > 0 && <li>{t.unknownClass}</li>}
          {analysis.positions.some((position) => position.fund?.key === "world") && analysis.positions.some((position) => position.fund?.key === "emerging") && <li>{t.possibleOverlap}</li>}
          {scenario?.scenario && analysis.positions.every((position) => ["equity", "bonds"].includes(position.assetClass)) && <li>{t.scenarioComparison(formatPercent(analysis.allocation.equity), scenarioEquity[scenario.scenario])}</li>}
          <li>{t.partial}</li><li>{t.overlap}</li><li>{t.compare}</li>
        </ul>
        <p>{t.unverified}</p>
      </div>}
    </section>
    <section className="portfolioSection" aria-labelledby="examples-title">
      <h2 id="examples-title">{t.examples}</h2><p>{t.examplesHelp}</p>
      <ul><li>{t.world}</li><li>{t.bondExample}</li><li>{t.emerging}</li></ul>
      <p>{t.sources}: <a href="https://www.borsaitaliana.it/borsa/etf/dettaglio.html?isin=IE00BK5BQT80" target="_blank" rel="noreferrer">VWCE</a> · <a href="https://www.blackrock.com/lu/professionals/en/products/291770" target="_blank" rel="noreferrer">AGGH</a> · <a href="https://www.ishares.com/it/investitori-privati/it/prodotti/264659/ishares-core-msci-em-imi-ucits-etf" target="_blank" rel="noreferrer">EIMI</a>.</p>
    </section>
  </main>;
}
