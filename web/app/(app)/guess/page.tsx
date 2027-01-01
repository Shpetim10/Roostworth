import type { Metadata } from "next";

import { GuessGame } from "@/components/app/guess-game";

const TITLE = "Guess the price";

export const metadata: Metadata = { title: TITLE };

export default function GuessPage() {
  return (
    <>
      <div className="space-y-2">
        <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Real flats in Tirana that our model never saw while it learned. Guess the price per night, then
          compare yourself with the model and with the simple rule: the middle price of flats with as many
          bedrooms, about as far from the centre.
        </p>
      </div>
      <GuessGame />
    </>
  );
}
