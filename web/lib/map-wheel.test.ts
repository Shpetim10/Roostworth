import { expect, test } from "vitest";

import { wheelDelta } from "./map-wheel";

test("two-axis trackpad and diagonal wheel motion stay pan gestures", () => {
  expect(wheelDelta({ deltaMode: 0, deltaX: 12.5, deltaY: -26, ctrlKey: false }, 500)).toEqual({
    x: 12.5,
    y: -26,
    zoom: false,
  });
});

test("Ctrl+wheel and browser-encoded trackpad pinch use the same focal zoom path", () => {
  expect(wheelDelta({ deltaMode: 0, deltaX: 0, deltaY: -2.2, ctrlKey: true }, 500)).toEqual({
    x: 0,
    y: -2.2,
    zoom: true,
  });
});

test("line and page wheel units are normalized before moving the camera", () => {
  expect(wheelDelta({ deltaMode: 1, deltaX: 2, deltaY: -3, ctrlKey: false }, 500)).toEqual({
    x: 32,
    y: -48,
    zoom: false,
  });
  expect(wheelDelta({ deltaMode: 2, deltaX: 1, deltaY: 1, ctrlKey: false }, 500)).toEqual({
    x: 500,
    y: 500,
    zoom: false,
  });
});
