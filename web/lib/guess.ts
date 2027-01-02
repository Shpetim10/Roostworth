// The rules of "Guess the price": one real flat per round, and who came closest.
import { z } from "zod";

import type { components } from "./api-types";
import { flatSchema, pinSchema } from "./flat";
import { euro } from "./format";

export type Quiz = components["schemas"]["QuizAnswer"];

const price = z.number().positive();
const quizSchema = z
  .object({
    example: z.boolean(),
    model_version: z.string().min(1),
    data_date: z.iso.date(),
    number: z.int().min(1),
    total: z.int().min(1),
    flat: flatSchema,
    pin: pinSchema,
    real_rate: price,
    predicted_rate: z
      .object({ low: z.number().nonnegative(), likely: price, high: price })
      .refine(({ low, likely, high }) => low <= likely && likely <= high),
    baseline_rate: price,
  })
  .refine(({ number, total }) => number <= total) satisfies z.ZodType<Quiz>;

/** One flat of the quiz. Without a number it is any of them. */
export async function fetchQuiz(number: number | null, signal: AbortSignal): Promise<Quiz> {
  const response = await fetch(`/api/quiz${number === null ? "" : `?number=${number}`}`, {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Quiz unavailable");
  return quizSchema.parse(await response.json());
}

/** Any flat of the quiz that was not shown yet, or null after the last one. */
export function nextNumber(
  total: number,
  shown: number[],
  random: () => number = Math.random,
): number | null {
  const left = Array.from({ length: total }, (_, index) => index + 1).filter(
    (number) => !shown.includes(number),
  );
  return left[Math.floor(random() * left.length)] ?? null;
}

/** Whole euros, like every price on the screen. */
export const guessSchema = z.int().min(1).max(1000);

export const PLAYERS = ["you", "model", "baseline"] as const;
export type Player = (typeof PLAYERS)[number];
export const PLAYER_NAMES: Record<Player, string> = {
  you: "You",
  model: "Our model",
  baseline: "Simple rule",
};

export type Round = { quiz: Quiz; guess: number };

/** What the screen shows of a round. Prices are rounded first and then compared, so that everyone in the room
 * can check the result. */
export function resultOf({ quiz, guess }: Round) {
  const real = Math.round(quiz.real_rate);
  const prices: Record<Player, number> = {
    you: guess,
    model: Math.round(quiz.predicted_rate.likely),
    baseline: Math.round(quiz.baseline_rate),
  };
  const off = (player: Player) => Math.abs(prices[player] - real);
  const least = Math.min(...PLAYERS.map(off));
  return {
    real,
    prices,
    /** In euros. */
    off: { you: off("you"), model: off("model"), baseline: off("baseline") },
    /** In a tie everyone who came closest wins the round. */
    winners: PLAYERS.filter((player) => off(player) === least),
  };
}

/** The average error of each player as a share of the real price, and the rounds won. */
export function scoreOf(rounds: Round[]): Record<Player, { error: number | null; won: number }> {
  const results = rounds.map(resultOf);
  const score = (player: Player) => ({
    error: results.length
      ? results.reduce((sum, { off, real }) => sum + off[player] / real, 0) / results.length
      : null,
    won: results.filter(({ winners }) => winners.includes(player)).length,
  });
  return { you: score("you"), model: score("model"), baseline: score("baseline") };
}

/** The round in words. */
export function describeRound(round: Round): string {
  const { real, off, winners } = resultOf(round);
  const names: Record<Player, string> = { you: "you", model: "our model", baseline: "the simple rule" };
  const first = winners.map((player) => names[player]);
  const closest =
    first.length === 3
      ? "All three came equally close."
      : `${first.join(" and ").replace(/^./, (letter) => letter.toUpperCase())} ${first.length === 1 && winners[0] !== "you" ? "was" : "were"} closest.`;
  return (
    `The real price is ${euro(real)} per night. You were ${euro(off.you)} off, our model ${euro(off.model)} ` +
    `and the simple rule ${euro(off.baseline)}. ${closest}`
  );
}
