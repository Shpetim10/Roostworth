import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

import { describeRound, fetchQuiz, guessSchema, nextNumber, type Quiz, resultOf, scoreOf } from "./guess";

const example: Quiz = JSON.parse(
  readFileSync(new URL("../../api/examples/quiz.json", import.meta.url), "utf8"),
);

/** A round with these prices. */
const round = (guess: number, real: number, model: number, baseline: number) => ({
  guess,
  quiz: {
    ...example,
    real_rate: real,
    predicted_rate: { low: 1, likely: model, high: 900 },
    baseline_rate: baseline,
  },
});

const answer = (body: unknown, ok = true) => {
  const fetch = vi.fn(async () => ({ ok, json: async () => body }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

test("the smallest distance to the real price wins, above or below it", () => {
  expect(resultOf(round(90, 100, 105, 130))).toMatchObject({
    off: { you: 10, model: 5, baseline: 30 },
    winners: ["model"],
  });
  expect(resultOf(round(103, 100, 95, 130)).winners).toEqual(["you"]);
  expect(resultOf(round(50, 100, 60, 101)).winners).toEqual(["baseline"]);
});

test("in a tie everyone who came closest wins", () => {
  expect(resultOf(round(95, 100, 105, 130)).winners).toEqual(["you", "model"]);
  expect(resultOf(round(100, 100, 100, 100)).winners).toEqual(["you", "model", "baseline"]);
});

test("prices are compared as they are shown, in whole euros", () => {
  // 43.4 is closer to 46.5 than 43 is, but the screen shows 43 for both.
  const { real, prices, winners } = resultOf(round(43, 46.5, 43.4, 39));
  expect([real, prices]).toEqual([47, { you: 43, model: 43, baseline: 39 }]);
  expect(winners).toEqual(["you", "model"]);
});

test("the score is the average error as a share of the real price, and the rounds won", () => {
  const score = scoreOf([round(90, 100, 105, 130), round(50, 50, 40, 50)]);
  expect(score.you.error).toBeCloseTo((0.1 + 0) / 2);
  expect(score.model.error).toBeCloseTo((0.05 + 0.2) / 2);
  expect(score.baseline.error).toBeCloseTo((0.3 + 0) / 2);
  // The second round is a tie, so both win it.
  expect([score.you.won, score.model.won, score.baseline.won]).toEqual([1, 1, 1]);
});

test("before the first round there is no average error", () => {
  expect(scoreOf([])).toEqual({
    you: { error: null, won: 0 },
    model: { error: null, won: 0 },
    baseline: { error: null, won: 0 },
  });
});

test("the round in words", () => {
  const words = (...prices: [number, number, number, number]) => describeRound(round(...prices));
  expect(words(90, 100, 105, 130)).toBe(
    "The real price is €100 per night. You were €10 off, our model €5 and the simple rule €30. Our model was closest.",
  );
  expect(words(101, 100, 105, 130)).toMatch(/ You were closest\.$/);
  expect(words(95, 100, 105, 130)).toMatch(/ You and our model were closest\.$/);
  expect(words(90, 100, 105, 95)).toMatch(/ Our model and the simple rule were closest\.$/);
  expect(words(100, 100, 100, 100)).toMatch(/ All three came equally close\.$/);
});

test.each([0, 0.37, 0.999999])("no flat comes up twice, and every flat comes up (random %d)", (random) => {
  const shown: number[] = [7]; // the first flat is chosen by the service
  for (let number; (number = nextNumber(60, shown, () => random)) !== null;) shown.push(number);
  expect(shown).toHaveLength(60);
  expect([...shown].sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, index) => index + 1));
});

test("a guess is a whole number of euros from 1 to 1,000", () => {
  for (const guess of [1, 60, 1000]) expect(guessSchema.safeParse(guess).success, `${guess}`).toBe(true);
  for (const guess of [0, -5, 1001, 45.5, NaN, undefined])
    expect(guessSchema.safeParse(guess).success, `${guess}`).toBe(false);
});

test("asks for any flat first, and then for a number", async () => {
  const fetch = answer(example);
  const { signal } = new AbortController();
  expect(await fetchQuiz(null, signal)).toEqual(example);
  await fetchQuiz(7, signal);
  expect(fetch.mock.calls.map((call: unknown[]) => call[0])).toEqual(["/api/quiz", "/api/quiz?number=7"]);
});

test("refuses an error and a damaged flat", async () => {
  const { signal } = new AbortController();
  answer({ error: "not_built" }, false);
  await expect(fetchQuiz(null, signal)).rejects.toThrow("Quiz unavailable");
  for (const damage of [
    { real_rate: 0 }, // an error cannot be a share of 0
    { number: 2 }, // of 1
    { predicted_rate: { low: 50, likely: 43, high: 51 } },
  ]) {
    answer({ ...example, ...damage });
    await expect(fetchQuiz(null, signal), JSON.stringify(damage)).rejects.toThrow();
  }
});
