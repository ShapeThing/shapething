import { expect, test } from "vite-plus/test";
import { tooltipPosition } from "./position.ts";

const viewport = { width: 1000, height: 800 };
const size = { width: 300, height: 100 };
const icon = (left: number, top: number) => ({ left, top, width: 20, height: 20 });

test("on the preferred side when it fits, centered on the anchor", () => {
  expect(tooltipPosition(icon(500, 400), size, viewport, "left")).toEqual({
    placement: "left",
    left: 192,
    top: 360,
    arrow: 50,
  });
});

test("on the opposite side when the preferred one is too narrow", () => {
  expect(tooltipPosition(icon(100, 400), size, viewport, "left")).toMatchObject({
    placement: "right",
    left: 128,
  });
});

test("above or below when neither side is wide enough", () => {
  const narrow = { width: 400, height: 800 };
  expect(tooltipPosition(icon(190, 400), size, narrow, "left").placement).toBe("top");
  expect(tooltipPosition(icon(190, 20), size, narrow, "left").placement).toBe("bottom");
});

test("slides along the edge to stay in the viewport, the arrow still at the anchor", () => {
  const { left, arrow } = tooltipPosition(icon(950, 400), size, viewport, "top");
  expect(left).toBe(1000 - 300 - 8);
  expect(left + arrow).toBe(960);
});

test("keeps the arrow off the corner when the anchor is at the very edge", () => {
  expect(tooltipPosition(icon(0, 400), size, viewport, "top")).toMatchObject({
    left: 8,
    arrow: 14,
  });
});

test("a tooltip larger than the viewport starts at its edge", () => {
  const large = { width: 300, height: 900 };
  expect(tooltipPosition(icon(500, 400), large, viewport, "left").top).toBe(8);
});
