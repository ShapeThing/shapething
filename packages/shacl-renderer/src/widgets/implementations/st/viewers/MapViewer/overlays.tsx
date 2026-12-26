import * as maplibregl from "maplibre-gl";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/helpers/iconify.ts";
import Link from "@/outputs/render/components/Link/index.tsx";
import { useResizedImage } from "@/outputs/render/hooks/useResizedImage.ts";
import type { Cluster } from "./clusters.ts";
import type { PlaceProperties } from "./geometry.ts";

// What is HTML on the map of widget.tsx: MapLibre places the element, React renders what is in it.

// An element at a place on the map.
function useMarkerElement(map: maplibregl.Map, lng: number, lat: number): HTMLElement {
  const [marker] = useState(
    () => new maplibregl.Marker({ element: document.createElement("div") }),
  );
  useEffect(() => {
    marker.setLngLat([lng, lat]).addTo(map);
    return () => {
      marker.remove();
    };
  }, [marker, map, lng, lat]);
  return marker.getElement();
}

const markerColor = (color: string | undefined) =>
  color ? ({ "--st-map-marker-color": color } as CSSProperties) : undefined;

/** A point with its icon, or else its picture, in it: the link to the place, when it has one. */
export function MapMarker({
  map,
  lngLat: [lng, lat],
  place,
  onHover,
}: {
  map: maplibregl.Map;
  lngLat: [number, number];
  place: PlaceProperties;
  onHover: (isHovered: boolean) => void;
}) {
  const element = useMarkerElement(map, lng, lat);

  const { title, color, iconName, icon, depiction, href } = place;
  const iconImage = useResizedImage(icon, { width: 48, height: 48, fit: "contain" });
  const picture = useResizedImage(iconName || icon ? undefined : depiction, {
    width: 80,
    height: 80,
    fit: "cover",
  });
  const image = iconImage ?? picture;
  const content = iconName ? (
    <Icon icon={iconName} aria-hidden="true" />
  ) : (
    image && <img src={image.src} onError={image.onError} alt="" draggable={false} />
  );
  const attributes = {
    className: "st-map-viewer__marker",
    "data-content": iconName ? "icon" : iconImage ? "icon-image" : picture ? "picture" : undefined,
    "aria-label": title,
    style: markerColor(color),
    // Dragging starts to move the map, also from here.
    draggable: false,
    onMouseEnter: () => onHover(true),
    onMouseLeave: () => onHover(false),
    onFocus: () => onHover(true),
    onBlur: () => onHover(false),
  };

  return createPortal(
    href ? (
      <Link href={href} {...attributes}>
        {content}
      </Link>
    ) : (
      <span role="img" {...attributes}>
        {content}
      </span>
    ),
    element,
  );
}

/** How many places there are around here (clusters.ts): a button that zooms in on them. */
export function ClusterMarker({
  map,
  cluster: {
    indexes,
    classification,
    color,
    lngLat: [lng, lat],
  },
  onHover,
  onOpen,
}: {
  map: maplibregl.Map;
  cluster: Cluster;
  onHover: (isHovered: boolean) => void;
  onOpen: () => void;
}) {
  const element = useMarkerElement(map, lng, lat);
  return createPortal(
    <button
      type="button"
      className="st-map-viewer__marker"
      data-content="cluster"
      aria-label={classification ? `${classification}: ${indexes.length}` : undefined}
      style={markerColor(color)}
      onClick={onOpen}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      {indexes.length}
    </button>,
    element,
  );
}

/** A popup at a place, while it is pointed at. */
export function MapPopup({
  map,
  lngLat,
  children,
}: {
  map: maplibregl.Map;
  lngLat: maplibregl.LngLatLike;
  children: ReactNode;
}) {
  const [content] = useState(() => document.createElement("div"));
  const [popup] = useState(
    () =>
      new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        focusAfterOpen: false,
        offset: 20,
        maxWidth: "18rem",
        className: "st-map-viewer__popup",
      }),
  );
  const { lng, lat } = maplibregl.LngLat.convert(lngLat);

  useEffect(() => {
    popup.setLngLat([lng, lat]);
  }, [popup, lng, lat]);
  useEffect(() => {
    popup.setDOMContent(content).addTo(map);
    return () => {
      popup.remove();
    };
  }, [popup, content, map]);

  return createPortal(children, content);
}

/** What a place is, by its picture and its texts. */
export function PlaceDetails({
  place: { title, classification, description, depiction },
}: {
  place: PlaceProperties;
}) {
  const picture = useResizedImage(depiction, { width: 576, height: 288, fit: "cover" });
  return (
    <>
      {picture && (
        <img
          className="st-map-viewer__popup-picture"
          src={picture.src}
          onError={picture.onError}
          alt=""
        />
      )}
      <div className="st-map-viewer__popup-title">{title}</div>
      {classification && (
        <div className="st-map-viewer__popup-classification">{classification}</div>
      )}
      {description && <div className="st-map-viewer__popup-description">{description}</div>}
    </>
  );
}
