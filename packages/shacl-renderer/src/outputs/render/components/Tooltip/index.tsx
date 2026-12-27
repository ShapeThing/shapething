import { clsx } from "clsx";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "./style.css";
import type { Severity } from "@/types/severity.ts";
import { tooltipPosition, type Placement, type TooltipPosition } from "./position.ts";

export type { Placement } from "./position.ts";

type Props = {
  tip: ReactNode;
  children: ReactNode;
  enabled: boolean;
  className?: string;
  severity?: Severity;
  bare?: boolean;
  // Preferred side, used whenever there's room for it - see tooltipPosition().
  placement?: Placement;
};

export default function Tooltip({
  tip,
  children,
  enabled,
  className,
  severity,
  bare,
  placement: preferredPlacement = "left",
}: Props) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Measured and placed here rather than by CSS anchor positioning, which sizes a tooltip to the
  // side it is on: a cramped side then squeezes it into a column instead of moving it elsewhere.
  const place = useCallback(() => {
    const wrapper = wrapperRef.current;
    const tooltip = tooltipRef.current;
    if (!wrapper || !tooltip) return;
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    setPosition(
      tooltipPosition(
        wrapper.getBoundingClientRect(),
        { width: tooltip.offsetWidth, height: tooltip.offsetHeight },
        { width, height },
        preferredPlacement,
      ),
    );
  }, [preferredPlacement]);

  const open = useCallback(() => {
    setShowTooltip(true);
  }, []);

  const close = useCallback(() => {
    setShowTooltip(false);
  }, []);

  useLayoutEffect(() => {
    if (!showTooltip) return;

    // In the top layer, above everything on the page whatever its z-index or stacking context -
    // e.g. a calendar's later day headers, which would otherwise paint over a tooltip in an
    // earlier day. "manual": it opens and closes with hover and focus, never by light dismiss.
    tooltipRef.current?.showPopover?.();
    place();

    const observer = new ResizeObserver(place);
    observer.observe(wrapperRef.current!);
    observer.observe(tooltipRef.current!);
    // Scrolled out of sight, also within a scrolling element: nothing left to point at.
    const visibility = new IntersectionObserver((entries) => {
      if (!entries.at(-1)!.isIntersecting) close();
    });
    visibility.observe(wrapperRef.current!);

    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);

    return () => {
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [showTooltip, place, close]);

  return !enabled ? (
    children
  ) : (
    <div
      ref={wrapperRef}
      className={clsx(
        "tooltip-wrapper",
        severity && `severity-${severity}`,
        bare && "tooltip-wrapper--bare",
        className,
      )}
      // Only needed when children aren't already a focusable element of their own (e.g. a
      // disabled button) - React's onFocus/onBlur below still fire on focus bubbling up from a
      // focusable child regardless, so giving the wrapper its own tab stop in that case would
      // just add a redundant stop before the child's.
      tabIndex={bare ? undefined : 0}
      onFocus={open}
      onBlur={(event) => {
        // Not when the focus only moves on into the tooltip, such as to a link in it.
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onMouseEnter={open}
      onMouseLeave={close}
    >
      {children}
      {/* After what it is about, so that Tab goes on into what can be focused in it. */}
      {showTooltip && (
        <div
          ref={tooltipRef}
          popover="manual"
          className="tooltip"
          data-placement={position?.placement ?? preferredPlacement}
          style={
            position &&
            ({
              left: position.left,
              top: position.top,
              "--arrow-offset": `${position.arrow}px`,
            } as React.CSSProperties)
          }
        >
          {tip}
        </div>
      )}
    </div>
  );
}
