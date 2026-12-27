"use client";

import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button.js";
import { Card } from "../../components/ui/card.js";
import { EDUCATION_MODULES, gradeAnswer, LESSONS, QUESTIONS, quizQuestion, quizQuestionIndices } from "../../lib/education.js";
import Navigation from "../navigation.js";
import "./education.css";

function newQuiz(moduleId, indices = quizQuestionIndices(moduleId), retry = false) {
  return { moduleId, indices, retry, index: 0, selected: null, checked: false, answers: [], finished: false };
}

export default function EducationPage() {
  const [lang, setLang] = useState("it");
  const [storageError, setStorageError] = useState("");
  const [quiz, setQuiz] = useState(() => newQuiz("basics"));
  const [helpTopic, setHelpTopic] = useState("");
  const text = (italian, english) => lang === "en" ? english : italian;
  const module = EDUCATION_MODULES.find((item) => item.id === quiz.moduleId);
  const quizTitle = quiz.moduleId === "all" ? text("Quiz completo", "Full quiz") : module.title[lang];
  const questionId = quiz.indices[quiz.index];
  const question = quizQuestion(lang, questionId);
  const currentAnswer = quiz.checked ? quiz.answers.at(-1) : null;
  const correctCount = quiz.answers.filter((answer) => answer.correct).length;
  const incorrect = quiz.answers.filter((answer) => !answer.correct);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ui-lang");
      if (saved === "it" || saved === "en") setLang(saved);
    } catch (error) {
      setStorageError(error.message || String(error));
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function verify() {
    if (quiz.selected == null || quiz.checked) return;
    const correct = gradeAnswer(question, quiz.selected);
    setQuiz((current) => ({ ...current, checked: true,
      answers: [...current.answers, { questionId, selected: current.selected, correct }] }));
  }

  function next() {
    setQuiz((current) => current.index === current.indices.length - 1
      ? { ...current, finished: true }
      : { ...current, index: current.index + 1, selected: null, checked: false });
  }

  return <main className="page educationPage educationPilot">
    <Navigation lang={lang} active="education" />
    <header className="educationHero">
      <p className="educationEyebrow">{text("Percorso di apprendimento", "Learning path")}</p>
      <h1 className="title">{text("Formazione finanziaria", "Financial education")}</h1>
      <p className="subtitle">{text("Parti dalle basi, impara a leggere un ETF e verifica le tue conoscenze un argomento alla volta.", "Start with the basics, learn to understand ETFs and check your knowledge one topic at a time.")}</p>
      <div className="educationHeroStats">
        <span><strong>{EDUCATION_MODULES.length}</strong> {text("argomenti", "topics")}</span>
        <span><strong>{LESSONS[lang].length}</strong> {text("lezioni", "lessons")}</span>
        <span><strong>{QUESTIONS[lang].length}</strong> {text("domande", "questions")}</span>
      </div>
      <a className="button primary" href="#education-path">{text("Esplora il percorso", "Explore the path")}</a>{" "}
      <a className="button" href="#education-quiz" onClick={() => setQuiz(newQuiz("all"))}>{text("Prova il quiz completo", "Try the full quiz")}</a>
    </header>
    <p className="seasonResearchNotice">{text("Contenuti didattici generali, non consigli di investimento. Risposte e punteggi restano nella pagina: non vengono salvati né inviati a servizi esterni.", "General educational content, not investment advice. Answers and scores stay on this page: they are not saved or sent to external services.")}</p>
    {storageError && <p className="error" role="alert">{text("Impossibile leggere la lingua salvata", "Could not read the saved language")}: {storageError}</p>}

    <div className="educationPilotLayout">
    <aside className="educationPilotSidebar">
      <Card className="educationPilotSidebarCard">
        <details open>
          <summary>{text("Indice degli argomenti", "Topic index")}</summary>
          <nav className="educationIndex" aria-label={text("Indice degli argomenti", "Topic index")}>
            {EDUCATION_MODULES.map((item, index) => <a href={`#learn-${item.id}`} key={item.id}><span>{String(index + 1).padStart(2, "0")}</span>{item.title[lang]}</a>)}
          </nav>
        </details>
      </Card>
    </aside>
    <div className="educationPilotContent">
    <details className="educationLesson">
      <summary>{text("Guida rapida: chiedi un concetto", "Quick guide: explore a concept")}</summary>
      <p>{text("È una guida locale con risposte predefinite, non un'AI generativa. Non riceve dati del portafoglio e non sceglie ETF.", "This is a local guide with predefined answers, not generative AI. It receives no portfolio data and does not choose ETFs.")}</p>
      <label>{text("Argomento", "Topic")} <select value={helpTopic} onChange={(event) => setHelpTopic(event.target.value)}>
        <option value="">{text("Seleziona", "Select")}</option><option value="etf">{text("Cos'è un ETF?", "What is an ETF?")}</option><option value="fees">{text("Quali costi controllare?", "Which costs should I check?")}</option><option value="choice">{text("Quale ETF comprare?", "Which ETF should I buy?")}</option>
      </select></label>
      {helpTopic === "etf" && <p>{text("Un ETF è un fondo negoziato in borsa che può detenere azioni, obbligazioni o altre attività. Può seguire un indice o essere gestito attivamente; diversificazione e rischi dipendono da ciò che contiene.", "An ETF is an exchange-traded fund that may hold stocks, bonds or other assets. It may track an index or be actively managed; diversification and risks depend on its holdings.")} <a href="https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-24" target="_blank" rel="noreferrer">Investor.gov · 23/02/2023</a>.</p>}
      {helpTopic === "fees" && <p>{text("Oltre ai costi correnti del fondo, verifica commissioni del broker e differenza denaro-lettera. Il TER già riflesso nel prezzo non va sottratto una seconda volta dai rendimenti storici.", "Besides ongoing fund expenses, check broker commissions and the bid-ask spread. Expenses already reflected in price must not be subtracted again from historical returns.")} <a href="https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/mutual-fund-and-etf-fees-and-expenses-investor-bulletin" target="_blank" rel="noreferrer">Investor.gov · 23/07/2025</a>.</p>}
      {helpTopic === "choice" && <p>{text("Non disponibile: questa guida non conosce la tua situazione e non formula raccomandazioni. Confronta documenti, costi e rischi e, se necessario, rivolgiti a un professionista.", "Unavailable: this guide does not know your circumstances and does not make recommendations. Compare documents, costs and risks and consult a professional if needed.")}</p>}
    </details>

    <section id="education-path" className="educationPath" aria-labelledby="education-path-title">
      <h2 id="education-path-title">{text("Scegli un argomento", "Choose a topic")}</h2>
      <p className="hint">{text("Apri le lezioni, poi prova il quiz dedicato. Puoi seguire l'ordine proposto o partire dall'argomento che ti interessa.", "Open the lessons, then try the topic quiz. Follow the suggested order or start with any topic.")}</p>
      <div className="educationModules">
        {EDUCATION_MODULES.map((item, index) => <section id={`learn-${item.id}`} className="educationModuleShell" aria-labelledby={`title-${item.id}`} key={item.id}>
          <Card className="educationModule">
          <div className="educationModuleHeader">
            <div><p className="educationEyebrow">{text("Argomento", "Topic")} {String(index + 1).padStart(2, "0")}</p><h3 id={`title-${item.id}`}>{item.title[lang]}</h3><p>{item.description[lang]}</p></div>
            <a className="button small" href="#education-quiz" onClick={() => setQuiz(newQuiz(item.id))}>{text("Fai il quiz", "Take quiz")} · {item.questions.length}</a>
          </div>
          <div className="educationLessons">{item.lessons.map((lessonIndex) => {
            const lesson = LESSONS[lang][lessonIndex];
            return <details className="educationLesson" key={lessonIndex}><summary>{lesson.title}</summary><p>{lesson.body}</p></details>;
          })}</div>
          </Card>
        </section>)}
      </div>
    </section>

    <details className="educationLesson educationExample"><summary>{text("Esempi illustrativi e controlli pratici", "Illustrative examples and practical checks")}</summary><p>{text("Tre combinazioni ipotetiche azioni / obbligazioni: 20% / 80%, 60% / 40%, 80% / 20%. Sono esempi, non portafogli consigliati; anche le obbligazioni possono perdere valore. Non includono liquidità, costi, tasse o esigenze individuali.", "Three hypothetical equity / bond combinations: 20% / 80%, 60% / 40%, 80% / 20%. These are examples, not recommended portfolios; bonds can lose value too. They exclude cash, costs, taxes and individual needs.")}</p><p>{text("Controlla indice, composizione, costi, valuta, borsa e documentazione del fondo. Prezzo di mercato, valore delle attività (NAV) e differenza tra prezzo denaro e lettera (spread) possono differire. Il trattamento fiscale dipende dalla situazione personale: verifica con un professionista.", "Check the index, holdings, costs, currency, exchange and fund documentation. Market price, net asset value (NAV) and the bid-ask spread can differ. Tax treatment depends on personal circumstances; consult a professional.")}</p></details>
    <p className="hint">{text("Credito, debito e cicli sono temi trattati anche nel canale", "Credit, debt and cycles are also discussed on the")} <a href="https://www.youtube.com/c/principlesbyraydalio" target="_blank" rel="noreferrer">Principles by Ray Dalio</a>. {text("Le lezioni e le domande qui sono originali e non sono contenuti ufficiali del canale.", "These lessons and questions are original and are not official channel content.")}</p>

    <section id="education-quiz" className="educationQuiz" aria-labelledby="quiz-title">
      <div className="educationQuizHeader"><div><p className="educationEyebrow">{text("Metti alla prova le conoscenze", "Test your knowledge")}</p><h2 id="quiz-title">{text("Quiz di formazione", "Learning quizzes")}</h2></div>
        <label>{text("Scegli il quiz", "Choose a quiz")}
          <select value={quiz.moduleId} onChange={(event) => setQuiz(newQuiz(event.target.value))}>
            {EDUCATION_MODULES.map((item) => <option value={item.id} key={item.id}>{item.title[lang]} · {item.questions.length}</option>)}
            <option value="all">{text("Quiz completo", "Full quiz")} · {QUESTIONS[lang].length}</option>
          </select>
        </label>
      </div>
      <p className="hint">{text("Cambiare quiz ricomincia il tentativo. Il punteggio serve solo a ripassare, non valuta l'idoneità a investire.", "Changing quiz starts a new attempt. The score is only for revision and does not assess investment suitability.")}</p>
      {quiz.finished ? <div className="educationQuizResult" role="status">
        <h3>{text("Risultato", "Result")} · {quizTitle}{quiz.retry ? ` · ${text("ripasso errori", "retry missed questions")}` : ""}</h3>
        <p><strong className="educationScore">{correctCount} / {quiz.indices.length}</strong> {text("risposte corrette", "correct answers")}</p>
        <p>{incorrect.length ? text("Ripassa le risposte da rivedere oppure riprova solo queste domande.", "Review your missed answers or retry only those questions.") : text("Hai completato il quiz senza errori in questo tentativo.", "You completed this attempt without errors.")}</p>
        <div className="actions"><Button type="button" onClick={() => setQuiz(newQuiz(quiz.moduleId))}>{text("Ricomincia il quiz", "Restart quiz")}</Button>
          {incorrect.length > 0 && <Button type="button" variant="outline" onClick={() => setQuiz(newQuiz(quiz.moduleId, incorrect.map((answer) => answer.questionId), true))}>{text("Riprova gli errori", "Retry missed questions")} · {incorrect.length}</Button>}</div>
        {incorrect.length > 0 && <details className="educationReview"><summary>{text("Rivedi le risposte da ripassare", "Review missed answers")}</summary>
          {incorrect.map((answer) => {
            const item = quizQuestion(lang, answer.questionId);
            return <div className="educationReviewItem" key={answer.questionId}><strong>{item.question}</strong>
              <p>{text("La tua risposta", "Your answer")}: {item.options[answer.selected]}</p>
              <p>{text("Risposta corretta", "Correct answer")}: {item.options[item.answer]}</p>
              <p>{text("Perché", "Why")}: {item.explanation}</p></div>;
          })}
        </details>}
      </div> : <>
        <div className="educationQuizProgress"><strong>{quizTitle}{quiz.retry ? ` · ${text("ripasso errori", "retry missed questions")}` : ""}</strong><span>{text("Domanda", "Question")} {quiz.index + 1} / {quiz.indices.length}</span></div>
        <progress value={quiz.index + Number(quiz.checked)} max={quiz.indices.length} aria-label={text("Avanzamento quiz", "Quiz progress")} />
        <fieldset className="quizOptions"><legend>{question.question}</legend>{question.options.map((option, optionIndex) => <label key={optionIndex} className={quiz.selected === optionIndex ? "selected" : undefined}><input type="radio" name={`question-${questionId}`} checked={quiz.selected === optionIndex} disabled={quiz.checked} onChange={() => setQuiz((current) => ({ ...current, selected: optionIndex }))} /><span>{option}</span></label>)}</fieldset>
        {!quiz.checked ? <Button type="button" disabled={quiz.selected == null} onClick={verify}>{text("Verifica risposta", "Check answer")}</Button> :
          <><div className={`educationFeedback ${currentAnswer.correct ? "correct" : "incorrect"}`} role="status">
            <strong>{currentAnswer.correct ? text("Risposta corretta", "Correct answer") : text("Risposta da rivedere", "Answer to review")}</strong>
            <p><b>{text("La tua risposta", "Your answer")}:</b> {question.options[quiz.selected]}</p>
            {!currentAnswer.correct && <p><b>{text("Risposta corretta", "Correct answer")}:</b> {question.options[question.answer]}</p>}
            <p><b>{text("Perché", "Why")}:</b> {question.explanation}</p>
          </div><Button type="button" onClick={next}>{quiz.index === quiz.indices.length - 1 ? text("Vedi risultato", "See result") : text("Prossima domanda", "Next question")}</Button></>}
      </>}
    </section>
    </div>
    </div>
  </main>;
}
