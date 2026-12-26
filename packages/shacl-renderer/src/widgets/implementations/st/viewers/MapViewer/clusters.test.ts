import type { Feature } from "geojson";
import { expect, test } from "vite-plus/test";
import { clusterPoints } from "./clusters.ts";

const point = (lng: number, lat: number, properties: object = {}): Feature => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties,
});

test("clusterPoints() takes points together that are close at this zoom, and lets them apart closer by", () => {
  const features = [point(4.9, 52.4), point(5.1, 52.1), point(100, 0)];
  const [cluster, ...others] = clusterPoints(features, 2);
  expect(others).toEqual([]);
  expect(cluster.indexes).toEqual([0, 1]);
  expect(cluster.bounds).toEqual([4.9, 52.1, 5.1, 52.4]);
  expect(cluster.lngLat[0]).toBeCloseTo(5);
  expect(cluster.lngLat[1]).toBeCloseTo(52.25, 1);
  expect(clusterPoints(features, 10)).toEqual([]);
});

test("clusterPoints() keeps classifications apart, and has a color when all have the same", () => {
  const features = [
    point(5, 52, { classification: "Museum", color: "red" }),
    point(5, 52, { classification: "Park", color: "green" }),
    point(5.01, 52, { classification: "Museum", color: "red" }),
    point(5.01, 52, { classification: "Park", color: "blue" }),
  ];
  expect(
    clusterPoints(features, 3).map(({ indexes, classification, color }) => ({
      indexes,
      classification,
      color,
    })),
  ).toEqual([
    { indexes: [0, 2], classification: "Museum", color: "red" },
    { indexes: [1, 3], classification: "Park", color: undefined },
  ]);
});

test("clusterPoints() leaves lines alone, and points at the same place when zoomed in fully", () => {
  const line: Feature = {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [5, 52],
        [6, 52],
      ],
    },
    properties: {},
  };
  expect(clusterPoints([line, line], 0)).toEqual([]);
  expect(clusterPoints([point(5, 52), point(5, 52)], 16)).toHaveLength(1);
  expect(clusterPoints([point(5, 52), point(5, 52)], 17)).toEqual([]);
});
