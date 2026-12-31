import { useState } from "react";

import { type Asked, newestShown, type Shown, updateState } from "@/lib/newest";

/** Keeps the last good answer of each panel until the newest input is answered. See lib/newest.ts. */
export function useNewest<Panels>(key: string, asked: { [Name in keyof Panels]: Asked<Panels[Name]> }) {
  const [kept, setKept] = useState<{ [Name in keyof Panels]?: Shown<Panels[Name]> }>({});
  const shown = newestShown(key, kept, asked);
  if (shown !== kept) setKept(shown);
  return { shown, stateOf: (name: keyof Panels) => updateState(key, shown, asked, name) };
}

const PAUSE_MS = 250;

/** Gives up after 15 seconds, or when a newer flat cancels the question. */
export const inTime = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(15_000)]);

/** Waits a moment first, so that a dragged slider sends one request. A newer flat cancels this one. */
export async function afterPause<T>(signal: AbortSignal, ask: (signal: AbortSignal) => Promise<T>) {
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  signal.throwIfAborted();
  return ask(inTime(signal));
}
