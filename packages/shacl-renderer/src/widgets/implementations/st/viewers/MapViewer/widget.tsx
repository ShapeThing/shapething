import type { Feature, FeatureCollection, Point } from "geojson";
import { useAllowedUrls } from "@/helpers/requestGuard.ts";
// MapLibre 6 ships no default export (see maplibre-gl-geo-editor's own README, which GeoEditor's
// widget.tsx depends on) - a namespace import both constructs values (maplibregl.Map, .Popup,
// .NavigationControl below) and resolves types (maplibregl.MapGeoJSONFeature/.GeoJSONSource).
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { defaultEnvironment } from "@/environment.ts";
import "@/helpers/configureMaplibreWorker.ts";
import Link from "@/outputs/render/components/Link/index.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { st } from "@/helpers/namespaces.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import { clusterPoints } from "./clusters.ts";
import { featureCollectionBounds, type PlaceProperties, valueToFeature } from "./geometry.ts";
import { ClusterMarker, MapMarker, MapPopup, PlaceDetails } from "./overlays.tsx";
import "./style.css";

const SOURCE_ID = "st-map-viewer-data";
const LAYER_IDS = ["st-map-viewer-polygons", "st-map-viewer-lines", "st-map-viewer-points"];

const DEFAULT_COLORS = { polygon: "#00ff7e", line: "#ff7e00", point: "#0062a3" };

// A feature's own color, or `fallback` without one and for a text that is no color.
const colorOr = (fallback: string): maplibregl.ExpressionSpecification => [
  "to-color",
  ["get", "color"],
  fallback,
];

// A point with an icon or a picture is a marker with that in it, which HTML can show without the image's
// host allowing it (CORS). Every other point is a circle of the map itself, however many there are.
const isMarker = (feature: Feature): feature is Feature<Point> => {
  const { icon, iconName, depiction } = (feature.properties ?? {}) as PlaceProperties;
  return feature.geometry.type === "Point" && Boolean(icon || iconName || depiction);
};

// Not the corners of lines and areas, which a circle layer has too.
const CIRCLES: maplibregl.FilterSpecification = [
  "all",
  ["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]],
  ["!", ["get", "isMarker"]],
];

// The features of the collection are identified by their index.
type Shown = { index: number; lngLat: maplibregl.LngLatLike };

/**
 * A property-wide viewer (see meta.ts's singleUnifiedWidget) plotting every value of the property
 * on one map, rather than rendering once per value - the map-viewer analogue of ValueTableViewer's
 * one-table-of-every-row. Each value is resolved to a GeoJSON feature by geometry.ts's
 * valueToFeature, which tries every representation this viewer understands (a GeoSPARQL WKT
 * literal, a plain GeoJSON string, or - one hop away, via st:GeoRole - a nested WKT/GeoJSON
 * literal) in turn, and stashes how it shows into the feature's own properties: its title, description
 * and classification (shui:LabelRole/DescriptionRole/ClassificationRole) for the popup, its color
 * (st:ColorRole), and the icon or picture (shui:IconRole/DepictionRole) its marker has. Hovering a
 * feature shows what it is; clicking it follows its link.
 */
// With enableExternalRequestApproval the map is only made once its style's origin is allowed
// (helpers/requestGuard.ts); an empty map area holds its place meanwhile. The tiles, glyphs and
// sprites the style points to are taken to come with it: MapLibre can't hold its requests.
export default function MapViewer(props: WidgetProps) {
  const { mapStyleUrl } = useEnvironment();
  const allowed = useAllowedUrls(mapStyleUrl ?? defaultEnvironment.mapStyleUrl);
  return allowed ? <MapViewerMap {...props} /> : <div className="st-map-viewer" />;
}

function MapViewerMap({ shape }: WidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map>();
  const [hovered, setHovered] = useState<Shown>();
  const [hoveredCluster, setHoveredCluster] = useState<PlaceProperties & Pick<Shown, "lngLat">>();
  // The link of what is clicked, for the features that are drawn by the map itself (see below).
  const [clickedHref, setClickedHref] = useState<string>();
  const linkRef = useRef<HTMLSpanElement>(null);
  const { activeLanguage } = useContentLanguage();
  const { mapStyleUrl } = useEnvironment();
  const rows = useDataGraphObjects(shape);
  // st:mapMaxZoom: how far fitting the values may zoom in, so a single point is shown with its
  // surroundings. keepHighestInteger (constraintResolutions.ts) resolves it to a number, as
  // st:imageWidth for ImageViewer.
  // A value that is no integer (parseInt gives NaN) is left out, so the map zooms as far as it can.
  const resolvedMaxZoom = shape.get(st("mapMaxZoom")) as unknown as number | undefined;
  const mapMaxZoom = Number.isFinite(resolvedMaxZoom) ? resolvedMaxZoom : undefined;

  const isClustered = (shape.get(st("mapCluster")) as unknown as boolean | undefined) === true;

  const collection = useMemo<FeatureCollection>(() => {
    const features = rows
      .map((row) => valueToFeature(shape, row, [activeLanguage]))
      .filter((feature) => feature !== undefined)
      .map((feature, index) => ({
        ...feature,
        id: index,
        properties: { ...feature.properties, isMarker: isMarker(feature) },
      }));
    return { type: "FeatureCollection", features };
  }, [rows, shape, activeLanguage]);

  // st:mapCluster. Half zoom levels, so they are not made again at every step of zooming.
  const [zoom, setZoom] = useState<number>();
  useEffect(() => {
    if (!map) return;
    const follow = () => setZoom(Math.round(map.getZoom() * 2) / 2);
    map.on("zoom", follow);
    return () => {
      map.off("zoom", follow);
    };
  }, [map]);
  const clusters = useMemo(
    () => (isClustered && zoom !== undefined ? clusterPoints(collection.features, zoom) : []),
    [isClustered, collection, zoom],
  );
  const single = useMemo<FeatureCollection>(() => {
    const clustered = new Set(clusters.flatMap(({ indexes }) => indexes));
    return clustered.size === 0
      ? collection
      : {
          ...collection,
          features: collection.features.filter((_, index) => !clustered.has(index)),
        };
  }, [collection, clusters]);

  // Map lifecycle (create once, destroy on unmount) is kept separate from applying `collection` -
  // this property's values can change after the map exists (e.g. edit mode rendering a read-only
  // shui:viewer widget alongside live editing elsewhere on the form), so re-mounting the whole map
  // on every data change would be both wasteful and visibly reset the user's current pan/zoom.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: mapStyleUrl ?? defaultEnvironment.mapStyleUrl!,
      maxZoom: 18,
    });
    map.addControl(new maplibregl.NavigationControl());
    setMap(map);
    return () => {
      map.remove();
      setMap(undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- create the map once (see above); recreating it would reset pan/zoom and drop the applied data
  }, []);

  useEffect(() => {
    if (!map) return;

    const applyData = () => {
      const source = map.getSource<maplibregl.GeoJSONSource>(SOURCE_ID);
      if (source) {
        source.setData(single);
      } else {
        map.addSource(SOURCE_ID, { type: "geojson", data: single });
        // All three layer types are always added regardless of which geometry types are actually
        // present - maplibre already only paints a layer's matching geometry type from a source
        // (a 'circle' layer ignores line/polygon features and vice versa), so there's no need to
        // filter per layer.
        map.addLayer({
          id: "st-map-viewer-polygons",
          type: "fill",
          source: SOURCE_ID,
          paint: {
            "fill-color": colorOr(DEFAULT_COLORS.polygon),
            "fill-opacity": 0.4,
            "fill-outline-color": colorOr("#007cbf"),
          },
        });
        map.addLayer({
          id: "st-map-viewer-lines",
          type: "line",
          source: SOURCE_ID,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": colorOr(DEFAULT_COLORS.line), "line-width": 4 },
        });
        // Points get a soft dark halo underneath the marker itself, so the white-ringed marker
        // stands out on light and dark basemaps alike. The halo is purely decorative and isn't in
        // LAYER_IDS, so hovering is driven by the marker layer only.
        map.addLayer({
          id: "st-map-viewer-points-halo",
          type: "circle",
          source: SOURCE_ID,
          filter: CIRCLES,
          paint: {
            "circle-radius": 14,
            "circle-color": "#000",
            "circle-opacity": 0.25,
            "circle-blur": 0.6,
          },
        });
        map.addLayer({
          id: "st-map-viewer-points",
          type: "circle",
          source: SOURCE_ID,
          filter: CIRCLES,
          paint: {
            "circle-radius": 9,
            "circle-color": colorOr(DEFAULT_COLORS.point),
            "circle-stroke-width": 3,
            "circle-stroke-color": "#fff",
          },
        });

        // Registered once, alongside the layers themselves. Which feature it is about is found in the
        // current collection when rendering.
        for (const layerId of LAYER_IDS) {
          const hover = ({ features, lngLat }: maplibregl.MapLayerMouseEvent) => {
            map.getCanvas().style.cursor = features?.[0]?.properties.href ? "pointer" : "";
            setHovered({ index: Number(features?.[0]?.id), lngLat });
          };
          map.on("mouseenter", layerId, hover);
          map.on("mousemove", layerId, hover);
          map.on("mouseleave", layerId, () => {
            map.getCanvas().style.cursor = "";
            setHovered(undefined);
          });
        }
        // A feature on the canvas is no link by itself: a click on it is one on a link to it, so
        // ShaclRenderer's resolveLink and the keys that open a new tab apply. A marker is a link.
        map.on("click", ({ point, originalEvent }) => {
          if ((originalEvent.target as Element).closest(".st-map-viewer__marker")) return;
          const [feature] = map.queryRenderedFeatures(point, { layers: LAYER_IDS });
          const href = feature?.properties.href as string | undefined;
          if (!href) return;
          flushSync(() => setClickedHref(href));
          const { ctrlKey, metaKey, shiftKey } = originalEvent;
          linkRef.current?.querySelector("a")?.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              ctrlKey,
              metaKey,
              shiftKey,
            }),
          );
        });
      }
    };

    // Once it is there the data can always change: also while tiles load, when the style isn't "loaded".
    if (map.getSource(SOURCE_ID) || map.isStyleLoaded()) applyData();
    else map.once("load", applyData);
  }, [map, single]);

  // Apart from the data, which is another selection of the same places at another zoom.
  useEffect(() => {
    if (!map) return;
    const bounds = featureCollectionBounds(collection);
    if (!bounds) return;
    // Fitting needs room for the padding: in a container without size (not laid out yet, or
    // hidden) MapLibre computes a NaN camera and throws. Fit once it has a size instead -
    // MapLibre tracks the container and fires "resize" when that changes.
    // A marker is larger than a circle.
    const padding = isClustered || collection.features.some(isMarker) ? 40 : 20;
    const fit = () => {
      const container = map.getContainer();
      if (container.clientWidth <= padding * 2 || container.clientHeight <= padding * 2) {
        map.once("resize", fit);
        return;
      }
      // maxZoom is only passed when set: MapLibre merges these options over its own defaults, so
      // an explicit `maxZoom: undefined` replaces the map's maxZoom and the fit yields a NaN camera.
      map.fitBounds(bounds, {
        padding,
        animate: false,
        ...(mapMaxZoom !== undefined && { maxZoom: mapMaxZoom }),
      });
    };
    fit();
  }, [map, collection, mapMaxZoom, isClustered]);

  const hoveredPlace = hovered && collection.features[hovered.index]?.properties;

  return (
    <>
      <div ref={containerRef} className="st-map-viewer" />
      {map &&
        single.features.map((feature) => {
          if (!isMarker(feature)) return null;
          const index = Number(feature.id);
          const lngLat = feature.geometry.coordinates as [number, number];
          return (
            <MapMarker
              key={index}
              map={map}
              lngLat={lngLat}
              place={feature.properties as PlaceProperties}
              onHover={(isHovered) => setHovered(isHovered ? { index, lngLat } : undefined)}
            />
          );
        })}
      {map &&
        clusters.map((cluster) => {
          const { indexes, classification, lngLat, bounds } = cluster;
          const names = indexes.map((index) => collection.features[index].properties?.title);
          return (
            <ClusterMarker
              key={`${indexes[0]} ${indexes.length}`}
              map={map}
              cluster={cluster}
              onHover={(isHovered) =>
                setHoveredCluster(
                  isHovered
                    ? { lngLat, title: classification, description: names.join("\n") }
                    : undefined,
                )
              }
              onOpen={() => {
                setHoveredCluster(undefined);
                map.fitBounds(bounds, { padding: 80 });
              }}
            />
          );
        })}
      {map && hoveredCluster && (
        <MapPopup key={hoveredCluster.description} map={map} lngLat={hoveredCluster.lngLat}>
          <PlaceDetails place={hoveredCluster} />
        </MapPopup>
      )}
      {map && hovered && hoveredPlace?.title && (
        // One per place: MapLibre puts it on the side where what is in it fits.
        <MapPopup key={hovered.index} map={map} lngLat={hovered.lngLat}>
          <PlaceDetails place={hoveredPlace} />
        </MapPopup>
      )}
      <span ref={linkRef} hidden>
        {clickedHref && <Link href={clickedHref} />}
      </span>
    </>
  );
}
