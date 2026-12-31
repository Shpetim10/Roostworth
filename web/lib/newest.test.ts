import { expect, test } from "vitest";

import { type Asked, newestShown, updateState } from "./newest";

type Panels = { price: string; similar: string };
const waiting: Asked<string> = { data: undefined, isFetching: true };
const failed: Asked<string> = { data: undefined, isFetching: false };
const answer = (data: string): Asked<string> => ({ data, isFetching: false });
const old = { price: { key: "A", data: "price A" }, similar: { key: "A", data: "similar A" } };

test("at the first flat each panel appears as soon as it can", () => {
  const asked = { price: answer("price A"), similar: waiting };
  const shown = newestShown<Panels>("A", {}, asked);
  expect(shown).toEqual({ price: old.price });
  expect(updateState("A", shown, asked, "price")).toBe("current");
  expect(updateState("A", shown, asked, "similar")).toBe("loading");
});

test("after a change all panels keep the old flat until every answer is there, then change together", () => {
  const half = { price: answer("price B"), similar: waiting };
  expect(newestShown<Panels>("B", old, half)).toBe(old);
  expect(updateState<Panels>("B", old, half, "price")).toBe("updating");
  expect(updateState<Panels>("B", old, half, "similar")).toBe("updating");
  const all = { price: answer("price B"), similar: answer("similar B") };
  const shown = newestShown<Panels>("B", old, all);
  expect(shown).toEqual({
    price: { key: "B", data: "price B" },
    similar: { key: "B", data: "similar B" },
  });
  expect(newestShown<Panels>("B", shown, all)).toBe(shown);
});

test("a failed panel keeps its old answer and says so, also while the others are new", () => {
  const asked = { price: answer("price B"), similar: failed };
  const shown = newestShown<Panels>("B", old, asked);
  expect(shown).toEqual({ price: { key: "B", data: "price B" }, similar: old.similar });
  expect(updateState("B", shown, asked, "price")).toBe("current");
  expect(updateState("B", shown, asked, "similar")).toBe("failed");
  const again = { ...asked, similar: waiting };
  expect(updateState("B", shown, again, "price")).toBe("current");
  expect(updateState("B", shown, again, "similar")).toBe("updating");
});

test("without any answer yet a failure has nothing to keep", () => {
  const asked = { price: failed, similar: failed };
  expect(newestShown<Panels>("A", {}, asked)).toEqual({});
  expect(updateState<Panels>("A", {}, asked, "price")).toBe("failed");
});

test("going back to the flat on the screen needs no update", () => {
  const asked = { price: answer("price A"), similar: answer("similar A") };
  expect(newestShown<Panels>("A", old, asked)).toBe(old);
  expect(updateState<Panels>("A", old, asked, "price")).toBe("current");
});
