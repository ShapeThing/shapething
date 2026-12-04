import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Localized } from "@fluent/react";
import { readStored, useStorageKey, writeStored } from "./storage.ts";

// A column's width lives in a CSS variable on the root element (`property`), so the layout using
// it stays in CSS; this only sets that variable and remembers it in localStorage (`storageKey`,
// per data model).
// `min` is a function: the page may set the minimum in CSS, see SidebarResizer. `max` may be one
// too, for a maximum that follows the window.
export type ResizerOptions = {
  property: string;
  storageKey: string;
  min: () => number;
  max: number | (() => number);
  // A message id, with the strip's .aria-label and .title.
  label: string;
  // The column's border the strip sits on: "end" for a column on the left, "start" for one on the
  // right, which grows when dragged to the left.
  edge?: "start" | "end";
};

const step = 16;

// Returns the strip to put inside the column, on the border given by `edge`: drag it, or focus it and
// use the arrow keys. A double click resets it. The data model's remembered width is applied when
// the strip mounts, before the page paints (see Resizer).
export function createResizer({
  property,
  storageKey,
  min,
  max: maxOption,
  label,
  edge = "end",
}: ResizerOptions) {
  const max = typeof maxOption === "number" ? () => maxOption : maxOption;
  const clamp = (width: number) => Math.round(Math.min(max(), Math.max(min(), width)));

  const apply = (width: number | undefined) => {
    const style = document.documentElement.style;
    if (width === undefined) style.removeProperty(property);
    else style.setProperty(property, `${width}px`);
  };

  const load = (key: string): number | undefined => {
    const stored = Number(readStored(key));
    return stored ? clamp(stored) : undefined;
  };

  return function Resizer() {
    const ref = useRef<HTMLDivElement>(null);
    const key = useStorageKey(storageKey);
    const [width, setWidth] = useState<number | undefined>(() => load(key));
    const save = (next: number | undefined) =>
      writeStored(key, next === undefined ? undefined : String(next));

    // The data model's width, before the page paints, so it doesn't first show another width and
    // then jump; again when the data model changes.
    useLayoutEffect(() => {
      const stored = load(key);
      apply(stored);
      setWidth(stored);
    }, [key]);

    const current = () => ref.current?.parentElement?.getBoundingClientRect().width ?? min();

    const resize = (next: number | undefined) => {
      const clamped = next === undefined ? undefined : clamp(next);
      apply(clamped);
      setWidth(clamped);
      return clamped;
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const column = event.currentTarget.parentElement?.getBoundingClientRect();
      if (!column) return;
      resize(edge === "end" ? event.clientX - column.left : column.right - event.clientX);
    };

    const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      event.currentTarget.releasePointerCapture(event.pointerId);
      save(clamp(current()));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      const grow = edge === "end" ? step : -step;
      const delta = { ArrowLeft: -grow, ArrowRight: grow }[event.key];
      if (event.key === "Home") save(resize(min()));
      else if (event.key === "End") save(resize(max()));
      else if (delta) save(resize(current() + delta));
      else return;
      event.preventDefault();
    };

    return (
      <Localized id={label} attrs={{ "aria-label": true, title: true }}>
        <div
          ref={ref}
          className={`st-manager__resizer st-manager__resizer--${edge}`}
          role="separator"
          aria-orientation="vertical"
          aria-valuemin={Math.round(min())}
          aria-valuemax={Math.round(max())}
          aria-valuenow={Math.round(width ?? current())}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={() => save(resize(undefined))}
          onKeyDown={onKeyDown}
        />
      </Localized>
    );
  };
}
