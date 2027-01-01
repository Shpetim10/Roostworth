"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Presentation, RotateCcw, TriangleAlert, Trophy, X } from "lucide-react";
import dynamic from "next/dynamic";
import { type FormEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { LoadingText, Placeholder } from "@/components/app/loading";
import { type Source, SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { inTime } from "@/hooks/use-newest";
import { AMENITY_LABELS, describeSize } from "@/lib/flat";
import { count, decimal, euro, percent, range } from "@/lib/format";
import {
  describeRound,
  fetchQuiz,
  guessSchema,
  nextNumber,
  type Player,
  PLAYER_NAMES,
  PLAYERS,
  type Quiz,
  resultOf,
  type Round,
  scoreOf,
} from "@/lib/guess";
import { SKANDERBEG_SQUARE } from "@/lib/map";
import { cn } from "@/lib/utils";

// MapLibre needs a browser.
const SimilarMap = dynamic(() => import("@/components/app/similar-map").then((file) => file.SimilarMap), {
  ssr: false,
  loading: () => <Placeholder className="size-full rounded-none" />,
});

const LANDMARK = { ...SKANDERBEG_SQUARE, name: "Skanderbeg Square" };
const ZOOM_LABELS: [string, string] = ["Zoom in on the flat", "Zoom out from the flat"];

// In the presentation view all sizes are in em, and the view sets its font size from the width of the screen.
type Size = { big: boolean };
const button = (big: boolean) =>
  cn("min-h-11 px-4", big && "h-auto rounded-xl px-[1em] py-[0.4em] text-[1em]");

function FlatDetails({ quiz, big }: { quiz: Quiz } & Size) {
  const { flat, pin, example } = quiz;
  const nights = flat.min_nights;
  const managed = flat.professional_management;
  // Everything the model knows about the flat, so that the game is fair.
  const facts = [
    ["Beds", count(flat.beds)],
    ["Baths", decimal(flat.baths, "en", flat.baths % 1 ? 1 : 0)],
    [
      "Shortest stay",
      nights === null ? "Not known" : `${count(nights)} ${nights === 1 ? "night" : "nights"}`,
    ],
    ["Cleaning fee", flat.cleaning_fee === null ? "Not known" : `${euro(flat.cleaning_fee)} per stay`],
    ["Professional manager", managed === null ? "Not known" : managed ? "Yes" : "No"],
  ];
  return (
    <section aria-label="The flat" className={cn("flex min-w-0 flex-col gap-4", big && "gap-[0.5em]")}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={cn("text-lg font-semibold", big && "text-[1.5em] leading-tight")}>
          {describeSize(flat)}
        </h3>
        {example ? <Badge variant="outline">Example data</Badge> : <SourceLabel source="real" />}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1">
        {facts.map(([name, value]) => (
          <div key={name} className="flex gap-2">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className={cn(big && "text-[0.85em] leading-snug")}>
        <span className="text-muted-foreground">Amenities </span>
        {flat.amenities.map((amenity) => AMENITY_LABELS[amenity]).join(", ") || "None listed"}
      </p>
      <div
        className={cn(
          "relative h-64 overflow-hidden rounded-lg border bg-muted",
          big &&
            "lg:h-auto lg:min-h-64 lg:flex-1 [&_.maplibregl-marker]:text-[clamp(1rem,min(1.5vw,2.6vh),3rem)] [&_.maplibregl-marker]:leading-normal",
        )}
      >
        <SimilarMap pin={pin} landmark={LANDMARK} label="This flat" zoomLabels={ZOOM_LABELS} />
      </div>
      {!big && <p className="text-[12.5px] text-muted-foreground">The position is rounded to about 100 m.</p>}
    </section>
  );
}

function GuessForm({ onGuess, focus, big }: { onGuess: (guess: number) => void; focus: boolean } & Size) {
  const id = useId();
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const guess = guessSchema.safeParse(text.trim() === "" ? undefined : Number(text));
    setWrong(!guess.success);
    if (guess.success) onGuess(guess.data);
  };
  return (
    <form onSubmit={submit} noValidate className={cn("space-y-4", big && "space-y-[1em]")}>
      <Field data-invalid={wrong || undefined}>
        <FieldLabel htmlFor={id} className={cn("text-base", big && "text-[1.7em] leading-tight")}>
          What does one night cost?
        </FieldLabel>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("text-2xl", big && "text-[3em] leading-none")}>
            €
          </span>
          <Input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoFocus={focus}
            data-first=""
            className={cn(
              "h-12 text-2xl tabular-nums md:text-2xl",
              big && "h-[1.5em] text-[3em] md:text-[3em]",
            )}
            value={text}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? `${id}-help ${id}-error` : `${id}-help`}
            onChange={(event) => {
              setText(event.target.value);
              setWrong(false);
            }}
          />
        </div>
        <FieldDescription id={`${id}-help`} className={cn(big && "text-[0.85em]")}>
          In whole euros per booked night, on average over 12 months, without the cleaning fee.
        </FieldDescription>
        {wrong && (
          <FieldError id={`${id}-error`} className={cn(big && "text-[0.85em]")}>
            Type a whole number from 1 to 1,000.
          </FieldError>
        )}
      </Field>
      <Button type="submit" className={button(big)}>
        Show the real price
      </Button>
    </form>
  );
}

function Price({
  title,
  value,
  source,
  won = false,
  big,
  children,
}: { title: string; value: number; source?: Source; won?: boolean; children: ReactNode } & Size) {
  return (
    <div
      role="group"
      aria-label={title}
      className={cn(
        "space-y-1 rounded-lg border bg-card p-4",
        won && "border-primary ring-1 ring-primary",
        big && "space-y-0 px-[0.7em] py-[0.35em]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h4 className="font-semibold">{title}</h4>
        {won && (
          <Badge>
            <Trophy aria-hidden="true" />
            Closest
          </Badge>
        )}
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span data-price="" className={cn("text-[28px] font-semibold", big && "text-[2.8em] leading-none")}>
          {euro(value)}
        </span>
        <span className={cn("text-muted-foreground", big && "text-[0.85em]")}>per night</span>
      </p>
      <p className={cn("text-[12.5px] text-muted-foreground tabular-nums", big && "text-[0.85em]")}>
        {children}
      </p>
      {source ? <SourceLabel source={source} /> : <Badge variant="outline">Example data</Badge>}
    </div>
  );
}

function Result({ round, big }: { round: Round } & Size) {
  const { quiz } = round;
  const { real, prices, off, winners } = resultOf(round);
  const away = (player: Player) => `${euro(off[player])} off (${percent(off[player] / real)})`;
  const { low, high } = quiz.predicted_rate;
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", big && "gap-[0.5em]")}>
      <Price title="Real price" value={real} source={quiz.example ? undefined : "real"} big={big}>
        Average of 12 months
      </Price>
      <Price title="Your guess" value={prices.you} source="entered" won={winners.includes("you")} big={big}>
        {away("you")}
      </Price>
      <Price
        title={PLAYER_NAMES.model}
        value={prices.model}
        source="predicted"
        won={winners.includes("model")}
        big={big}
      >
        Range {range(low, high, euro)}
        <br />
        {away("model")}
      </Price>
      <Price
        title={PLAYER_NAMES.baseline}
        value={prices.baseline}
        source="calculated"
        won={winners.includes("baseline")}
        big={big}
      >
        {away("baseline")}
      </Price>
    </div>
  );
}

function Score({ rounds, big }: { rounds: Round[] } & Size) {
  const score = scoreOf(rounds);
  const cell = cn("text-right tabular-nums", big && "px-[0.5em] py-[0.15em] text-[1.15em] font-semibold");
  const head = cn("h-auto py-2 whitespace-normal", big && "px-[0.5em] py-[0.15em] whitespace-nowrap");
  const rows = [
    {
      name: "Average error",
      unit: "of the real price",
      of: (player: Player) => {
        const { error } = score[player];
        return error === null ? "–" : percent(error);
      },
    },
    { name: "Rounds won", unit: undefined, of: (player: Player) => count(score[player].won) },
  ];
  return (
    <section aria-label="Score" className={cn("space-y-2", big && "space-y-0")}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">
          Score after {count(rounds.length)} {rounds.length === 1 ? "round" : "rounds"}
        </h3>
        <SourceLabel source="calculated" />
      </div>
      <Table className={cn(big && "text-[1em]")}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className={head}>
              <span className="sr-only">Measure</span>
            </TableHead>
            {PLAYERS.map((player) => (
              <TableHead key={player} scope="col" className={cn(head, "text-right")}>
                {PLAYER_NAMES[player]}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ name, unit, of }) => (
            <TableRow key={name}>
              <TableHead scope="row" className={cn(head, "font-normal")}>
                {name} {unit && !big && <span className="text-muted-foreground">{unit}</span>}
              </TableHead>
              {PLAYERS.map((player) => (
                <TableCell key={player} className={cell}>
                  {of(player)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

/** It takes the focus, so that Enter goes on. The page does not scroll to it, past the result. */
function NextButton({ onClick, big }: { onClick: () => void } & Size) {
  const element = useRef<HTMLButtonElement>(null);
  useEffect(() => element.current!.focus({ preventScroll: true }), []);
  return (
    <Button ref={element} data-first="" className={button(big)} onClick={onClick}>
      Next flat
      <ArrowRight aria-hidden="true" />
    </Button>
  );
}

/** A window over the whole screen. The browser keeps the focus inside, and Escape closes it. */
function PresentationView({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // A layout effect closes it while it is still on the page. Only then does the focus go back to its button.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Presentation view"
      // In development React closes and opens it once more, and this event comes after that.
      onClose={(event) => !event.currentTarget.open && onClose()}
      className="m-0 h-dvh max-h-none w-dvw max-w-none flex-col gap-[0.6em] overflow-y-auto bg-background p-[1em] text-[clamp(1.125rem,min(1.75vw,3.1vh),3.5rem)] leading-normal text-foreground open:flex [&_[data-slot=badge]]:h-auto [&_[data-slot=badge]]:text-[0.7em] [&_[data-slot=badge]_svg]:size-[1em]! [&_button_svg]:size-[1em]!"
    >
      {children}
    </dialog>
  );
}

// Each game asks for its first flat itself, and never gets the one that an earlier game started with.
let games = 0;
const newGame = () => ++games;

/** Guess what a real flat costs per night, against our model and the simple rule. */
export function GuessGame() {
  const [rounds, setRounds] = useState<Round[]>([]);
  // The flat to ask for. Without a number it is any, because only the first answer says how many there are.
  const [asked, setAsked] = useState<{ game: number; number: number | null }>(() => ({
    game: newGame(),
    number: null,
  }));
  const [big, setBig] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const {
    data: quiz,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["quiz", asked.game, asked.number],
    queryFn: ({ signal }) => fetchQuiz(asked.number, inTime(signal)),
    gcTime: Infinity, // whoever leaves the page and comes back finds the same flat
  });
  const last = rounds.at(-1);
  const done = last && last.quiz.number === quiz?.number ? last : undefined;
  const shown = rounds.map((round) => round.quiz.number);
  const total = quiz?.total ?? last?.quiz.total;
  const over = total !== undefined && shown.length >= total;

  const next = () => {
    const number = nextNumber(total!, shown);
    if (number !== null) setAsked({ ...asked, number });
    // The new flat is further up. In the presentation view the focus goes to the price instead.
    if (!big) title.current?.focus();
  };
  const restart = () => {
    setRounds([]);
    setAsked({ game: newGame(), number: total === undefined ? null : nextNumber(total, []) });
  };

  const header = (big: boolean) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2
        ref={big ? undefined : title}
        tabIndex={-1}
        className={cn("scroll-mt-20 font-display text-2xl outline-none", big && "text-[1.5em] leading-tight")}
      >
        Round {count(rounds.length + (done ? 0 : 1))}
        {total !== undefined && ` of ${count(total)}`}
      </h2>
      <div className="flex flex-wrap gap-2">
        {big && done && !over && <NextButton onClick={next} big />}
        <Button variant="outline" className={button(big)} onClick={restart}>
          <RotateCcw aria-hidden="true" />
          Start again
        </Button>
        <Button variant="outline" className={button(big)} onClick={() => setBig(!big)}>
          {big ? <X aria-hidden="true" /> : <Presentation aria-hidden="true" />}
          {big ? "Close presentation" : "Presentation view"}
        </Button>
      </div>
    </div>
  );

  const game = (big: boolean) => (
    <>
      {quiz ? (
        <div key="flat" className={cn("grid gap-6 lg:grid-cols-2", big && "gap-[1em] lg:flex-1")}>
          <FlatDetails quiz={quiz} big={big} />
          <div className={cn("min-w-0 space-y-6", big && "space-y-[0.6em]")}>
            <section aria-label="Your turn" className="space-y-4">
              {/* Always there, so that a screen reader announces the result when it comes. In the presentation
                  view the prices below say the same. */}
              <p role="status" className={done && !big ? "text-base" : "sr-only"}>
                {done && describeRound(done)}
              </p>
              {done ? (
                <Result round={done} big={big} />
              ) : (
                <GuessForm
                  key={`${asked.game}-${quiz.number}`}
                  // On a phone the keyboard would cover the flat.
                  focus={big}
                  onGuess={(guess) => setRounds([...rounds, { quiz, guess }])}
                  big={big}
                />
              )}
              {done && over && (
                <p className="font-semibold">That was the last flat. Start again for a new game.</p>
              )}
              {done && !over && !big && <NextButton onClick={next} big={false} />}
            </section>
            <Score rounds={rounds} big={big} />
          </div>
        </div>
      ) : isError && !isFetching ? (
        <div key="problem" className="rounded-lg border bg-card p-6">
          <div role="alert">
            <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
            <h3 className="font-semibold">No flat to guess</h3>
            <p className="mt-2 text-muted-foreground">
              Check that the local prediction service is running and that data/processed/quiz.json is on this
              computer. It is not in Git, because it holds real listings. Your score is kept.
            </p>
          </div>
          <Button variant="outline" className={cn("mt-4", button(big))} onClick={() => void refetch()}>
            <RotateCcw aria-hidden="true" />
            Load the flat again
          </Button>
        </div>
      ) : (
        <div key="loading" className="space-y-4">
          <p role="status">
            <LoadingText>Loading the flat…</LoadingText>
          </p>
          <div className="grid gap-6 lg:grid-cols-2">
            <Placeholder className="h-96 rounded-lg" />
            <Placeholder className="h-44 rounded-lg" />
          </div>
        </div>
      )}
      {!quiz && <Score rounds={rounds} big={big} />}
    </>
  );

  return (
    <div className="grid grid-cols-1 gap-6 text-sm">
      {/* It stays below the presentation view, so that the focus returns to its button. */}
      {header(false)}
      {big ? (
        <PresentationView onClose={() => setBig(false)}>
          {header(true)}
          {game(true)}
        </PresentationView>
      ) : (
        game(false)
      )}
    </div>
  );
}
