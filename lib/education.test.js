import test from "node:test";
import assert from "node:assert/strict";
import { EDUCATION_MODULES, gradeAnswer, LESSONS, QUESTIONS, quizQuestion, quizQuestionIndices } from "./education.js";

test("quiz grading identifies correct and incorrect answers and rejects invalid choices", () => {
  const question = { options: ["a", "b", "c"], answer: 1 };
  assert.equal(gradeAnswer(question, 1), true);
  assert.equal(gradeAnswer(question, 0), false);
  assert.throws(() => gradeAnswer(question, -1));
  assert.throws(() => gradeAnswer(question, 3));
  assert.throws(() => gradeAnswer(question, null));
});

test("each bilingual lesson and question belongs to exactly one quiz module", () => {
  const lessonIndices = EDUCATION_MODULES.flatMap((module) => module.lessons).sort((a, b) => a - b);
  const questionIndices = quizQuestionIndices("all").sort((a, b) => a - b);
  assert.equal(LESSONS.it.length, LESSONS.en.length);
  assert.equal(QUESTIONS.it.length, QUESTIONS.en.length);
  assert.deepEqual(lessonIndices, LESSONS.it.map((_, index) => index));
  assert.deepEqual(questionIndices, QUESTIONS.it.map((_, index) => index));
  for (const module of EDUCATION_MODULES) {
    assert.ok(module.lessons.length > 0 && module.questions.length > 0);
    assert.deepEqual(quizQuestionIndices(module.id), module.questions);
    assert.ok(module.title.it && module.title.en && module.description.it && module.description.en);
  }
  assert.throws(() => quizQuestionIndices("unknown"));
});

test("answer order rotates consistently without changing the correct answer", () => {
  for (const lang of ["it", "en"]) for (let index = 0; index < QUESTIONS[lang].length; index += 1) {
    const original = QUESTIONS[lang][index];
    const presented = quizQuestion(lang, index);
    assert.equal(presented.options[presented.answer], original.options[original.answer]);
    assert.equal(gradeAnswer(presented, presented.answer), true);
    assert.equal(gradeAnswer(presented, (presented.answer + 1) % presented.options.length), false);
    assert.ok(presented.question && presented.explanation && presented.options.every(Boolean));
  }
  assert.throws(() => quizQuestion("it", -1));
  assert.throws(() => quizQuestion("invalid", 0));
});
