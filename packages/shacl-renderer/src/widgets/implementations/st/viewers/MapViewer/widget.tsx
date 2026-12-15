import type { FeatureCollection } from "geojson";
import { useAllowedUrls } from "@/helpers/requestGuard.ts";
// MapLibre 6 ships no default export (see maplibre-gl-geo-editor's own README, which GeoEditor's
// widget.tsx depends on) - a namespace import both constructs values (maplibregl.Map, .Popup,
// .NavigationControl below) and resolves types (maplibregl.MapGeoJSONFeature/.GeoJSONSource).
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef } from "react";
import { defaultEnvironment } from "@/environment.ts";
import "@/helpers/configureMaplibreWorker.ts";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useDataGraphObjects } from "@/outputs/render/hooks/useDataGraphObjects.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { st } from "@/helpers/namespaces.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import { featureCollectionBounds, valueToFeature } from "./geometry.ts";
import "./style.css";

const SOURCE_ID = "st-map-viewer-data";
const LAYER_IDS = ["st-map-viewer-polygons", "st-map-viewer-lines", "st-map-viewer-points"];

// Built via textContent, never innerHTML/setHTML - title/classification come from RDF literal
// values (see geometry.ts's tooltipProperties), which this widget has no business treating as HTML.
function popupContent(feature: maplibregl.MapGeoJSONFeature): HTMLElement | null {
  const title = feature.properties.title;
  if (typeof title !== "string") return null;

  const container = document.createElement("div");
  container.className = "st-map-viewer__popup";

  const titleEl = document.createElement("div");
  titleEl.className = "st-map-viewer__popup-title";
  titleEl.textContent = title;
  container.appendChild(titleEl);

  const classification = feature.properties.classification;
  if (typeof classification === "string") {
    const classificationEl = document.createElement("div");
    classificationEl.className = "st-map-viewer__popup-classification";
    classificationEl.textContent = classification;
    container.appendChild(classificationEl);
  }

  return container;
}

/**
 * A property-wide viewer (see meta.ts's singleUnifiedWidget) plotting every value of the property
 * on one map, rather than rendering once per value - the map-viewer analogue of ValueTableViewer's
 * one-table-of-every-row. Each value is resolved to a GeoJSON feature by geometry.ts's
 * valueToFeature, which tries every representation this viewer understands (a GeoSPARQL WKT
 * literal, a plain GeoJSON string, or - one hop away, via st:GeoRole - a nested WKT/GeoJSON
 * literal) in turn, and stashes a resolved title/classification (via shui:LabelRole/
 * ClassificationRole) into the feature's own properties for the hover popup below.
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
  const mapRef = useRef<maplibregl.Map | null>(null);
  const { activeLanguage } = useContentLanguage();
  const { mapStyleUrl } = useEnvironment();
  const rows = useDataGraphObjects(shape);
  // st:mapMaxZoom: how far fitting the values may zoom in, so a single point is shown with its
  // surroundings. keepHighestInteger (constraintResolutions.ts) resolves it to a number, as
  // st:imageWidth for ImageViewer.
  // A value that is no integer (parseInt gives NaN) is left out, so the map zooms as far as it can.
  const resolvedMaxZoom = shape.get(st("mapMaxZoom")) as unknown as number | undefined;
  const mapMaxZoom = Number.isFinite(resolvedMaxZoom) ? resolvedMaxZoom : undefined;

  const collection = useMemo<FeatureCollection>(() => {
    const features = rows
      .map((row) => valueToFeature(shape, row, [activeLanguage]))
      .filter((feature) => feature !== undefined);
    return { type: "FeatureCollection", features };
  }, [rows, shape, activeLanguage]);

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
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- create the map once (see above); recreating it would reset pan/zoom and drop the applied data
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyData = () => {
      const source = map.getSource<maplibregl.GeoJSONSource>(SOURCE_ID);
      if (source) {
        source.setData(collection);
      } else {
        map.addSource(SOURCE_ID, { type: "geojson", data: collection });
        // All three layer types are always added regardless of which geometry types are actually
        // present - maplibre already only paints a layer's matching geometry type from a source
        // (a 'circle' layer ignores line/polygon features and vice versa), so there's no need to
        // filter per layer.
        map.addLayer({
          id: "st-map-viewer-polygons",
          type: "fill",
          source: SOURCE_ID,
          paint: { "fill-color": "#00ff7e", "fill-opacity": 0.4, "fill-outline-color": "#007cbf" },
        });
        map.addLayer({
          id: "st-map-viewer-lines",
          type: "line",
          source: SOURCE_ID,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#ff7e00", "line-width": 4 },
        });
        // Points get a soft dark halo underneath the marker itself, so the white-ringed marker
        // stands out on light and dark basemaps alike. The halo is purely decorative and isn't in
        // LAYER_IDS, so hovering is driven by the marker layer only.
        map.addLayer({
          id: "st-map-viewer-points-halo",
          type: "circle",
          source: SOURCE_ID,
          filter: ["==", ["geometry-type"], "Point"],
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
          paint: {
            "circle-radius": 9,
            "circle-color": "#0062a3",
            "circle-stroke-width": 3,
            "circle-stroke-color": "#fff",
          },
        });

        // One shared popup, reused across all three layers - registered once here (alongside the
        // layers themselves), not in the effect below, so it isn't torn down/rebuilt on every data
        // update.
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 16 });
        for (const layerId of LAYER_IDS) {
          map.on("mouseenter", layerId, (event) => {
            const feature = event.features?.[0];
            const content = feature && popupContent(feature);
            if (!content) return;
            map.getCanvas().style.cursor = "pointer";
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
          });
          map.on("mousemove", layerId, (event) => {
            if (popup.isOpen()) popup.setLngLat(event.lngLat);
          });
          map.on("mouseleave", layerId, () => {
            map.getCanvas().style.cursor = "";
            popup.remove();
          });
        }
      }

      const bounds = featureCollectionBounds(collection);
      if (!bounds) return;
      // Fitting needs room for the padding: in a container without size (not laid out yet, or
      // hidden) MapLibre computes a NaN camera and throws. Fit once it has a size instead -
      // MapLibre tracks the container and fires "resize" when that changes.
      const padding = 20;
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
    };

    if (map.isStyleLoaded()) applyData();
    else map.once("load", applyData);
  }, [collection, mapMaxZoom]);

  return <div ref={containerRef} className="st-map-viewer" />;
}
