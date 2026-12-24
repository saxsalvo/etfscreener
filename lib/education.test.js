import test from "node:test";
import assert from "node:assert/strict";
import { gradeAnswer } from "./education.js";

test("quiz grading identifies correct and incorrect answers and rejects invalid choices", () => {
  const question = { options: ["a", "b", "c"], answer: 1 };
  assert.equal(gradeAnswer(question, 1), true);
  assert.equal(gradeAnswer(question, 0), false);
  assert.throws(() => gradeAnswer(question, -1));
  assert.throws(() => gradeAnswer(question, 3));
  assert.throws(() => gradeAnswer(question, null));
});
