export const LESSONS = {
  it: [
    { title: "Rendimento e rischio", body: "Il rendimento misura la variazione di valore; il rischio include perdite, oscillazioni e difficoltà a vendere. Rendimenti passati non garantiscono quelli futuri." },
    { title: "Azioni, obbligazioni ed ETF", body: "Un'azione rappresenta una quota di un'impresa; un'obbligazione è un prestito a un emittente. Un ETF è un fondo quotato che raccoglie più attività, ma può anche essere molto concentrato." },
    { title: "Diversificazione", body: "Distribuire gli investimenti tra emittenti e attività può ridurre il rischio specifico. Non elimina le perdite: strumenti diversi possono scendere insieme." },
    { title: "Inflazione e interesse composto", body: "L'inflazione riduce il potere d'acquisto. Reinvestire i rendimenti può produrre interesse composto, ma risultati, costi e inflazione non sono costanti." },
    { title: "Tassi e obbligazioni", body: "A parità delle altre condizioni, quando i tassi di mercato salgono il prezzo delle obbligazioni esistenti tende a scendere. Anche le obbligazioni comportano rischio di credito." },
    { title: "Credito, debito e cicli", body: "Il credito può anticipare consumi e investimenti, ma il debito richiede pagamenti futuri. Economia e mercati attraversano fasi diverse: la durata e l'esito di ogni ciclo non sono prevedibili con certezza." },
    { title: "Costi e valuta", body: "Il TER è un costo annuo del fondo; spread, commissioni e tasse sono ulteriori. La valuta di quotazione non elimina da sola il rischio di cambio delle attività sottostanti." },
    { title: "Prima di decidere", body: "Considera obiettivi, orizzonte, necessità di liquidità e capacità di sostenere perdite. Leggi la documentazione dello strumento e, se necessario, confrontati con un professionista qualificato." },
  ],
  en: [
    { title: "Return and risk", body: "Return measures change in value; risk includes losses, fluctuations and difficulty selling. Past returns do not guarantee future results." },
    { title: "Shares, bonds and ETFs", body: "A share represents ownership in a company; a bond is a loan to an issuer. An ETF is an exchange-traded fund holding assets, but it can still be highly concentrated." },
    { title: "Diversification", body: "Spreading investments across issuers and assets can reduce specific risk. It does not prevent losses: different investments can fall together." },
    { title: "Inflation and compounding", body: "Inflation reduces purchasing power. Reinvested returns can compound, but returns, costs and inflation are not constant." },
    { title: "Rates and bonds", body: "Other things equal, when market interest rates rise, existing bond prices tend to fall. Bonds also carry credit risk." },
    { title: "Credit, debt and cycles", body: "Credit can bring spending and investment forward, but debt requires future payments. Economies and markets move through phases whose duration and outcomes cannot be predicted with certainty." },
    { title: "Costs and currency", body: "TER is an annual fund cost; spreads, brokerage fees and taxes are additional. Listing currency alone does not eliminate currency risk in underlying assets." },
    { title: "Before deciding", body: "Consider your goals, time horizon, need for liquidity and ability to withstand losses. Read fund documentation and consult a qualified professional if needed." },
  ],
};

export const QUESTIONS = {
  it: [
    { question: "Che cosa rappresenta un'azione?", options: ["Una quota di una società", "Un prestito garantito allo Stato", "Un conto senza rischio"], answer: 0, explanation: "L'azione rappresenta una partecipazione in un'impresa e il suo valore può variare." },
    { question: "Che cosa rappresenta un'obbligazione?", options: ["Una quota di proprietà della banca centrale", "Un prestito a un emittente", "Una garanzia di guadagno"], answer: 1, explanation: "L'emittente prende a prestito capitale; prezzo e rimborso sono soggetti a rischi." },
    { question: "Un ETF diversificato elimina il rischio di perdite?", options: ["Sì, sempre", "Solo se è quotato in euro", "No, può comunque perdere valore"], answer: 2, explanation: "La diversificazione può ridurre rischi specifici, non elimina il rischio di mercato." },
    { question: "Se l'inflazione supera il rendimento nominale, cosa accade al potere d'acquisto?", options: ["Generalmente diminuisce", "Aumenta sempre", "Rimane necessariamente invariato"], answer: 0, explanation: "Se i prezzi crescono più del capitale, con quel capitale si possono acquistare meno beni." },
    { question: "A parità di altre condizioni, cosa tende ad accadere ai prezzi delle obbligazioni esistenti quando i tassi salgono?", options: ["Salgono sempre", "Tendono a scendere", "Non cambiano mai"], answer: 1, explanation: "Nuove obbligazioni più remunerative rendono generalmente meno attraenti quelle già emesse." },
    { question: "Che cos'è il TER?", options: ["Il rendimento minimo garantito", "L'imposta su ogni acquisto", "Una misura dei costi annui del fondo"], answer: 2, explanation: "Il TER esprime costi annui del fondo; non comprende necessariamente tutte le spese dell'investitore." },
    { question: "La quotazione di un ETF in euro elimina sempre il rischio cambio?", options: ["No, conta anche l'esposizione delle attività sottostanti", "Sì, automaticamente", "Sì, ma solo nei giorni festivi"], answer: 0, explanation: "Un ETF quotato in euro può detenere attività esposte a valute diverse." },
    { question: "Quale affermazione descrive meglio il debito?", options: ["È sempre gratuito", "Permette di usare risorse ora, con obblighi futuri", "Non comporta mai rischi"], answer: 1, explanation: "Il debito anticipa risorse ma richiede rimborsi e può comportare interessi." },
    { question: "Cosa può contribuire alla crescita composta nel tempo?", options: ["Reinvestire i rendimenti, quando presenti", "Ignorare costi e perdite", "Pretendere rendimenti costanti"], answer: 0, explanation: "I rendimenti reinvestiti possono a loro volta produrre rendimenti, senza garanzia di risultato." },
    { question: "Che cosa indicano molti acquisti o grandi volumi di scambio di un ETF?", options: ["Certamente nuovi capitali netti nel fondo", "Certamente un aumento futuro del prezzo", "Attività di negoziazione, non necessariamente flussi netti"], answer: 2, explanation: "Gli scambi tra investitori non dimostrano da soli sottoscrizioni o riscatti netti del fondo." },
  ],
  en: [
    { question: "What does a share represent?", options: ["Ownership in a company", "A guaranteed government loan", "A risk-free account"], answer: 0, explanation: "A share represents an ownership interest in a company, and its value can change." },
    { question: "What does a bond represent?", options: ["Ownership of the central bank", "A loan to an issuer", "A guaranteed profit"], answer: 1, explanation: "The issuer borrows capital; the price and repayment are subject to risks." },
    { question: "Does a diversified ETF eliminate the risk of loss?", options: ["Yes, always", "Only if listed in euros", "No, it can still lose value"], answer: 2, explanation: "Diversification may reduce specific risks but does not eliminate market risk." },
    { question: "If inflation exceeds nominal returns, what happens to purchasing power?", options: ["It generally falls", "It always rises", "It necessarily stays the same"], answer: 0, explanation: "If prices rise faster than capital, that capital buys fewer goods." },
    { question: "Other things equal, what tends to happen to existing bond prices when rates rise?", options: ["They always rise", "They tend to fall", "They never change"], answer: 1, explanation: "New bonds with higher yields generally make existing bonds less attractive." },
    { question: "What is TER?", options: ["A guaranteed minimum return", "A tax on every purchase", "A measure of annual fund costs"], answer: 2, explanation: "TER expresses annual fund costs; it does not necessarily include all investor expenses." },
    { question: "Does listing an ETF in euros always eliminate currency risk?", options: ["No, underlying currency exposure also matters", "Yes, automatically", "Yes, but only on holidays"], answer: 0, explanation: "A euro-listed ETF can hold assets exposed to other currencies." },
    { question: "Which best describes debt?", options: ["It is always free", "It provides resources now with future obligations", "It never involves risk"], answer: 1, explanation: "Debt brings resources forward but requires repayment and may involve interest." },
    { question: "What can contribute to compound growth over time?", options: ["Reinvesting returns when available", "Ignoring costs and losses", "Expecting constant returns"], answer: 0, explanation: "Reinvested returns can themselves generate returns, without a guaranteed outcome." },
    { question: "What does high trading volume in an ETF indicate?", options: ["Definitely new net inflows into the fund", "Definitely a future price increase", "Trading activity, not necessarily net flows"], answer: 2, explanation: "Trading between investors does not by itself establish net fund subscriptions or redemptions." },
  ],
};

export function gradeAnswer(question, selected) {
  if (!question || !Number.isInteger(selected) || selected < 0 || selected >= question.options.length) {
    throw new Error("Risposta non valida");
  }
  return selected === question.answer;
}
