"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import {
  type Flat,
  flatSchema,
  loadMoney,
  type Money,
  MONEY_KEY,
  moneySchema,
  NO_MONEY,
  type Pin,
  pinSchema,
  type Place,
  placeToQuery,
  queryToPlace,
  readShareLink,
  saveMoney,
} from "@/lib/flat";

// The flat lives in the address

/** Changes that follow each other faster than this, such as a dragged slider, are one step for Back. */
const ONE_STEP_MS = 1000;
let lastChange = { href: "", time: 0 };

// Reads the address itself, because useSearchParams can be one change behind.
function changePlace(change: (place: Place) => Place) {
  const { pathname, search } = window.location;
  const place = queryToPlace(search);
  const next = placeToQuery(change(place));
  if (next === placeToQuery(place)) return;

  const sameStep = lastChange.href === window.location.href && Date.now() - lastChange.time < ONE_STEP_MS;
  window.history[sameStep ? "replaceState" : "pushState"](null, "", `${pathname}?${next}`);
  lastChange = { href: window.location.href, time: Date.now() };
}

/** Changes some fields. Values outside the limits change nothing. */
function setFlat(changes: Partial<Flat>) {
  changePlace((place) => {
    const result = flatSchema.safeParse({ ...place.flat, ...changes });
    return result.success ? { ...place, flat: result.data } : place;
  });
}

/** Moves the pin, or removes it with null. A pin outside the drawn map changes nothing. */
function setPin(pin: Pin | null) {
  changePlace((place) => {
    const result = pinSchema.nullable().safeParse(pin);
    return result.success ? { ...place, pin: result.data } : place;
  });
}

/** The flat of all screens. Next.js needs a <Suspense> around every component that uses it. */
export function useFlat() {
  const query = useSearchParams().toString();
  return useMemo(() => {
    const place = queryToPlace(query);
    /** The address of another screen, with the same flat. */
    const linkTo = (path: string) => (query ? `${path}?${placeToQuery(place)}` : path);
    return { ...place, setFlat, setPin, linkTo };
  }, [query]);
}

// Money lives in this browser

const storage = () => window.localStorage;
const listeners = new Set<() => void>();
let money: Money | null = null;
const RENT_SOURCE_KEY = "roostworth-rent-source";
type RentSource = "entered" | "reference" | "example-reference";
let rentSource: RentSource | null = null;

function currentRentSource(): RentSource {
  if (rentSource !== null) return rentSource;
  rentSource = "entered";
  try {
    const saved: unknown = JSON.parse(storage().getItem(RENT_SOURCE_KEY) ?? "null");
    if (
      typeof saved === "object" &&
      saved !== null &&
      "value" in saved &&
      "source" in saved &&
      typeof saved.value === "number" &&
      saved.value === currentMoney().ownRent &&
      (saved.source === "reference" || saved.source === "example-reference")
    )
      rentSource = saved.source;
  } catch {
    /* Unavailable storage leaves the amount usable with no reference attribution. */
  }
  return rentSource;
}

function currentMoney(): Money {
  money ??= loadMoney(storage);
  return money;
}

/** Changes some amounts. Negative amounts change nothing. */
function setMoney(changes: Partial<Money>, source?: RentSource) {
  const result = moneySchema.safeParse({ ...currentMoney(), ...changes });
  if (!result.success) return;
  currentRentSource();
  money = result.data;
  saveMoney(money, storage);
  if ("ownRent" in changes) {
    rentSource = source ?? "entered";
    try {
      if (rentSource === "entered") storage().removeItem(RENT_SOURCE_KEY);
      else storage().setItem(RENT_SOURCE_KEY, JSON.stringify({ value: money.ownRent, source: rentSource }));
    } catch {
      /* Like money storage, provenance storage is best effort. */
    }
  }
  listeners.forEach((listener) => listener());
}

function setReferenceRent(value: number, example: boolean) {
  setMoney({ ownRent: value }, example ? "example-reference" : "reference");
}

function subscribe(listener: () => void) {
  // Another tab changed the money, or cleared the storage.
  const reload = (event: StorageEvent) => {
    if (event.key !== null && event.key !== MONEY_KEY && event.key !== RENT_SOURCE_KEY) return;
    money = null;
    rentSource = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", reload);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", reload);
  };
}

/** What the user typed, in euros. Never put it in an address, a request or a log. */
export function useMoney() {
  return {
    money: useSyncExternalStore(subscribe, currentMoney, () => NO_MONEY),
    rentSource: useSyncExternalStore(subscribe, currentRentSource, () => "entered" as const),
    setMoney,
    setReferenceRent,
  };
}

/** Opens share links: the flat moves behind the ?, the money into this browser, and the # disappears. */
export function FlatProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const open = () => {
      const shared = readShareLink(window.location.hash);
      if (!shared) return;
      setMoney(shared.money);
      router.replace(`${window.location.pathname}?${placeToQuery(shared.place)}`, { scroll: false });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [router]);

  return children;
}
