"use client";

import { useEffect, useState } from "react";
import { gradeAnswer, LESSONS, QUESTIONS } from "../../lib/education.js";
import Navigation from "../navigation.js";

export default function EducationPage() {
  const [lang, setLang] = useState("it");
  const [storageError, setStorageError] = useState("");
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const text = (italian, english) => lang === "en" ? english : italian;
  const questions = QUESTIONS[lang];
  const question = questions[index];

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
    if (selected == null || checked) return;
    if (gradeAnswer(question, selected)) setScore((value) => value + 1);
    setChecked(true);
  }

  function next() {
    if (index === questions.length - 1) {
      setFinished(true);
    } else {
      setIndex((value) => value + 1);
      setSelected(null);
      setChecked(false);
    }
  }

  function restart() {
    setIndex(0);
    setSelected(null);
    setChecked(false);
    setScore(0);
    setFinished(false);
  }

  return <main className="page educationPage">
    <Navigation lang={lang} active="education" />
    <h1 className="title">{text("Formazione finanziaria", "Financial education")}</h1>
    <p className="subtitle">{text("Concetti essenziali, spiegati in modo semplice, e un quiz per verificare ciò che hai imparato.", "Essential concepts explained simply, plus a quiz to check what you learned.")}</p>
    <p className="seasonResearchNotice">{text("Contenuti didattici generali, non consigli di investimento. Nessuna risposta viene salvata o inviata a servizi esterni.", "General educational content, not investment advice. Answers are not saved or sent to external services.")}</p>
    {storageError && <p className="error" role="alert">{text("Impossibile leggere la lingua salvata", "Could not read the saved language")}: {storageError}</p>}
    <section aria-labelledby="lessons-title"><h2 id="lessons-title">{text("Lezioni brevi", "Short lessons")}</h2><div className="educationLessons">{LESSONS[lang].map((lesson, i) => <details className="educationLesson" key={lesson.title}><summary><span>{i + 1}.</span> {lesson.title}</summary><p>{lesson.body}</p></details>)}</div></section>
    <details className="educationLesson educationExample"><summary>{text("Esempi illustrativi e controlli pratici", "Illustrative examples and practical checks")}</summary><p>{text("Tre combinazioni ipotetiche azioni / obbligazioni: 20% / 80%, 60% / 40%, 80% / 20%. Sono esempi, non portafogli consigliati; anche le obbligazioni possono perdere valore. Non includono liquidità, costi, tasse o esigenze individuali.", "Three hypothetical equity / bond combinations: 20% / 80%, 60% / 40%, 80% / 20%. These are examples, not recommended portfolios; bonds can lose value too. They exclude cash, costs, taxes and individual needs.")}</p><p>{text("Controlla indice, composizione, costi, valuta, borsa e documentazione del fondo. Prezzo di mercato, valore delle attività (NAV) e differenza tra prezzo denaro e lettera (spread) possono differire. Il trattamento fiscale dipende dalla situazione personale: verifica con un professionista.", "Check the index, holdings, costs, currency, exchange and fund documentation. Market price, net asset value (NAV) and the bid-ask spread can differ. Tax treatment depends on personal circumstances; consult a professional.")}</p></details>
    <p className="hint">{text("Un controllo periodico può evidenziare cambiamenti nei pesi del portafoglio; eventuali modifiche possono comportare costi e conseguenze fiscali.", "Periodic reviews can reveal changes in portfolio weights; changes may involve costs and tax consequences.")}</p>
    <p className="hint">{text("Credito, debito e cicli sono temi trattati anche nel canale", "Credit, debt and cycles are also discussed on the")} <a href="https://www.youtube.com/c/principlesbyraydalio" target="_blank" rel="noreferrer">Principles by Ray Dalio</a>. {text("Le lezioni e le domande qui sono originali e non sono contenuti ufficiali del canale.", "These lessons and questions are original and are not official channel content.")}</p>
    <section className="educationQuiz" aria-labelledby="quiz-title">
      <h2 id="quiz-title">{text("Quiz: mettiti alla prova", "Quiz: test yourself")}</h2>
      {finished ? <div role="status"><p>{text("Risposte corrette", "Correct answers")}: <strong>{score} / {questions.length}</strong></p><p>{text("Il punteggio serve solo a ripassare, non valuta l'idoneità a investire.", "The score is only for revision and does not assess investment suitability.")}</p><button className="button primary" onClick={restart}>{text("Ricomincia", "Try again")}</button></div> :
        <><p>{text("Domanda", "Question")} {index + 1} / {questions.length}</p>
          <fieldset className="quizOptions"><legend>{question.question}</legend>{question.options.map((option, optionIndex) => <label key={option}><input type="radio" name={`question-${index}`} checked={selected === optionIndex} disabled={checked} onChange={() => setSelected(optionIndex)} /> {option}</label>)}</fieldset>
          {!checked ? <button className="button primary" disabled={selected == null} onClick={verify}>{text("Verifica risposta", "Check answer")}</button> :
            <><p role="status" className={gradeAnswer(question, selected) ? "positive" : "negative"}><strong>{gradeAnswer(question, selected) ? text("Corretto.", "Correct.") : text("Non esatto.", "Not quite.")}</strong> {question.explanation}</p>{!gradeAnswer(question, selected) && <p>{text("Risposta corretta", "Correct answer")}: {question.options[question.answer]}</p>}<button className="button primary" onClick={next}>{index === questions.length - 1 ? text("Vedi risultato", "See result") : text("Prossima domanda", "Next question")}</button></>}
        </>}
    </section>
  </main>;
}
