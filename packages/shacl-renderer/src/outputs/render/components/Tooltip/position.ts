export type Placement = "left" | "right" | "top" | "bottom";

type Rect = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };

export type TooltipPosition = {
  placement: Placement;
  left: number;
  top: number;
  // Where the arrow is along the tooltip's edge facing the anchor, from that edge's start.
  arrow: number;
};

// Between the anchor and the tooltip, which the arrow fills - .tooltip's --tooltip-gap in style.css.
export const GAP = 8;
// Between the tooltip and the edges of the viewport.
const VIEWPORT_MARGIN = 8;
// Keeps the arrow off the tooltip's rounded corners.
const ARROW_EDGE_MARGIN = 14;

const OPPOSITE: Record<Placement, Placement> = {
  left: "right",
  right: "left",
  top: "bottom",
  bottom: "top",
};
const PLACEMENTS: Placement[] = ["top", "bottom", "right", "left"];

// `max` first: something larger than its room starts at `min` and runs off the far end.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/**
 * Where a tooltip of `size` goes next to `anchor`, in viewport coordinates: on the `preferred` side
 * if it fits there, else on the opposite side, else on one of the other two (or, when it fits
 * nowhere, on the side it overflows least). It is centered on the anchor, and slides along that side
 * as far as it takes to stay within the viewport, while the arrow keeps pointing at the anchor.
 */
export function tooltipPosition(
  anchor: Rect,
  size: Size,
  viewport: Size,
  preferred: Placement,
): TooltipPosition {
  const isSideways = (placement: Placement) => placement === "left" || placement === "right";
  // What is left on a side once the tooltip is there; negative when it doesn't fit.
  const spare = (placement: Placement) => {
    const room = {
      left: anchor.left,
      right: viewport.width - anchor.left - anchor.width,
      top: anchor.top,
      bottom: viewport.height - anchor.top - anchor.height,
    }[placement];
    return room - (isSideways(placement) ? size.width : size.height) - GAP - VIEWPORT_MARGIN;
  };

  const candidates = [...new Set([preferred, OPPOSITE[preferred], ...PLACEMENTS])];
  const placement =
    candidates.find((candidate) => spare(candidate) >= 0) ??
    candidates.reduce((best, candidate) => (spare(candidate) > spare(best) ? candidate : best));

  const within = (value: number, length: number, room: number) =>
    clamp(value, VIEWPORT_MARGIN, room - length - VIEWPORT_MARGIN);
  const centerX = anchor.left + anchor.width / 2;
  const centerY = anchor.top + anchor.height / 2;
  const left = within(
    {
      left: anchor.left - GAP - size.width,
      right: anchor.left + anchor.width + GAP,
      top: centerX - size.width / 2,
      bottom: centerX - size.width / 2,
    }[placement],
    size.width,
    viewport.width,
  );
  const top = within(
    {
      left: centerY - size.height / 2,
      right: centerY - size.height / 2,
      top: anchor.top - GAP - size.height,
      bottom: anchor.top + anchor.height + GAP,
    }[placement],
    size.height,
    viewport.height,
  );

  const [center, length] = isSideways(placement)
    ? [centerY - top, size.height]
    : [centerX - left, size.width];
  // A tooltip shorter than the two margins has its arrow in the middle.
  const margin = Math.min(ARROW_EDGE_MARGIN, length / 2);
  return { placement, left, top, arrow: clamp(center, margin, length - margin) };
}
