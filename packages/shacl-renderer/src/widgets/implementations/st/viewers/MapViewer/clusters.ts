import type { Feature, Point } from "geojson";
import type { PlaceProperties } from "./geometry.ts";

/** Points of one classification that are too close together to tell apart, as one. */
export type Cluster = {
  // Of the features, in the order they were given.
  indexes: number[];
  classification?: string;
  // The one they all have.
  color?: string;
  lngLat: [number, number];
  // [minLng, minLat, maxLng, maxLat]
  bounds: [number, number, number, number];
};

// How close, in pixels: about as wide as a marker.
const RADIUS = 40;
// From here on every point is by itself: two at the very same place would never come apart.
const LAST_ZOOM = 17;

// Web Mercator, as MapLibre draws the world: in tiles of 512 pixels, from 0 to 1 over its width.
const toWorld = ([lng, lat]: number[]): [number, number] => {
  const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [lng / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
};
const toLngLat = ([x, y]: [number, number]): [number, number] => [
  (x - 0.5) * 360,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI,
];

/**
 * The clusters among `features` at `zoom` (st:mapCluster): each point that is in none yet takes those of
 * its own classification around it. A point with none around it is in no cluster, nor is a line or an
 * area.
 */
export function clusterPoints(features: Feature[], zoom: number): Cluster[] {
  if (zoom >= LAST_ZOOM) return [];
  const size = 512 * 2 ** zoom;
  const points = features.flatMap((feature, index) => {
    if (feature.geometry.type !== "Point") return [];
    const { classification, color } = (feature.properties ?? {}) as PlaceProperties;
    const { coordinates } = feature.geometry as Point;
    const [x, y] = toWorld(coordinates).map((each) => each * size) as [number, number];
    return [{ index, classification, color, coordinates, x, y, taken: false }];
  });

  // By squares of the radius, so only the points in those around it are looked at.
  const cell = (x: number, y: number, classification = "") => `${x} ${y} ${classification}`;
  const cells = new Map<string, typeof points>();
  for (const point of points) {
    const key = cell(
      Math.floor(point.x / RADIUS),
      Math.floor(point.y / RADIUS),
      point.classification,
    );
    const known = cells.get(key);
    if (known) known.push(point);
    else cells.set(key, [point]);
  }

  return points.flatMap((point): Cluster[] => {
    if (point.taken) return [];
    const [column, row] = [Math.floor(point.x / RADIUS), Math.floor(point.y / RADIUS)];
    const near = [-1, 0, 1]
      .flatMap((dx) =>
        [-1, 0, 1].flatMap(
          (dy) => cells.get(cell(column + dx, row + dy, point.classification)) ?? [],
        ),
      )
      .filter(
        (other) => !other.taken && Math.hypot(other.x - point.x, other.y - point.y) <= RADIUS,
      );
    if (near.length < 2) return [];
    for (const other of near) other.taken = true;
    const mean = (of: (each: (typeof near)[number]) => number) =>
      near.reduce((sum, each) => sum + of(each), 0) / near.length;
    const lngs = near.map(({ coordinates }) => coordinates[0]);
    const lats = near.map(({ coordinates }) => coordinates[1]);
    return [
      {
        indexes: near.map(({ index }) => index).sort((a, b) => a - b),
        classification: point.classification,
        color: near.every(({ color }) => color === point.color) ? point.color : undefined,
        lngLat: toLngLat([mean(({ x }) => x) / size, mean(({ y }) => y) / size]),
        bounds: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
      },
    ];
  });
}
