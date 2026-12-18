import { Localized } from "@fluent/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { use, useEffect, useRef, useState, type CSSProperties } from "react";
import { useContentLanguage } from "../app/contentLanguage.tsx";
import { LanguagesContext, useBestByLanguage } from "../app/termLabel.ts";
import { localName } from "@shapething/shacl-renderer";
import { NavLink } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { termToSegment } from "../data-model/segments.ts";
import { resourcePath } from "./ResourcePage.tsx";
import { termKey } from "../data-model/rdf.ts";
import { useRowDetails } from "./details.ts";
import { levelOf, type HierarchyRow } from "./queries.ts";
import type { Hierarchy } from "./roles.ts";

// A level that is loading, failed, or there.
type Level = HierarchyRow[] | "loading" | "failed";

// A line of the tree as it shows: a row at its depth, or a level below an open row that is still
// loading. `key` is the row's place, the rows above it included: a node under two parents is two
// rows, opened apart.
type Line =
  | { kind: "row"; row: HierarchyRow; depth: number; key: string }
  | { kind: "loading" | "failed"; depth: number; key: string };

const childKey = (parent: string, row: HierarchyRow) => `${parent}\u0000${termKey(row.term)}`;

// The data graph's nodes in the hierarchy the shapes graph's roles describe. Only the top level is
// loaded at first, a level below a row when it is opened, and only the rows on screen are built:
// their labels and counts load in batches (details.ts).
// `filter`: what the facets above it let through, a pattern over ?this (facetShape.ts).
export function HierarchyTree({ hierarchy, filter }: { hierarchy: Hierarchy; filter: string }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const { language: chosen } = useContentLanguage();
  const languages = use(LanguagesContext);
  const language = (chosen === "all" ? (languages[0] ?? "en") : chosen).split("-")[0]!;
  const bestByLanguage = useBestByLanguage();

  const [levels, setLevels] = useState(() => new Map<string, Level>());
  const [open, setOpen] = useState(() => new Set<string>());
  // An edit, another language or other filters: what is open stays open, its levels load again.
  const [source, setSource] = useState({ store, hierarchy, language, filter });
  if (
    source.store !== store ||
    source.hierarchy !== hierarchy ||
    source.language !== language ||
    source.filter !== filter
  ) {
    setSource({ store, hierarchy, language, filter });
    setLevels(new Map());
  }

  const lines: Line[] = [];
  const missing: string[] = [];
  const walk = (key: string, depth: number) => {
    const level = levels.get(key);
    if (level === undefined || level === "loading" || level === "failed") {
      if (level === undefined) missing.push(key);
      // Its own key: the level's is its row's.
      lines.push({ kind: level === "failed" ? "failed" : "loading", depth, key: `${key}\u0001` });
      return;
    }
    for (const row of level) {
      const rowKey = childKey(key, row);
      lines.push({ kind: "row", row, depth, key: rowKey });
      if (row.hasChildren && open.has(rowKey)) walk(rowKey, depth + 1);
    }
  };
  walk("", 0);

  // The term each level's key ends with, to load the level below it.
  const parentOf = useRef(new Map<string, HierarchyRow>());
  for (const line of lines) if (line.kind === "row") parentOf.current.set(line.key, line.row);

  useEffect(() => {
    if (missing.length === 0) return;
    setLevels((levels) => {
      const next = new Map(levels);
      for (const key of missing) next.set(key, "loading");
      return next;
    });
    for (const key of missing) {
      const parent = key ? parentOf.current.get(key)?.term : undefined;
      levelOf(store, hierarchy, language, filter, parent).then(
        (rows) => setLevels((levels) => new Map(levels).set(key, rows)),
        (error) => {
          console.warn("[shacl-manager] Could not load a level of the hierarchy:", error);
          setLevels((levels) => new Map(levels).set(key, "failed"));
        },
      );
    }
    // The keys stand for the levels to load: once asked for, a level is loading and missing no more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, hierarchy, language, filter, missing.join("\n")]);

  const scroller = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 28,
    overscan: 12,
    getItemKey: (index) => lines[index]!.key,
  });
  const items = virtualizer.getVirtualItems();
  const onScreen = items.flatMap(({ index }) => {
    const line = lines[index]!;
    return line.kind === "row" ? [line.row.term] : [];
  });
  const details = useRowDetails(store, hierarchy, filter, onScreen);
  const detailsOf = new Map(onScreen.map((term, index) => [termKey(term), details[index]]));

  const toggle = (key: string) =>
    setOpen((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div className="st-hierarchy" ref={scroller}>
      <div className="st-hierarchy__space" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((item) => {
          const line = lines[item.index]!;
          const style = {
            transform: `translateY(${item.start}px)`,
            "--depth": line.depth,
          } as CSSProperties;
          if (line.kind !== "row") {
            return (
              <div
                key={item.key}
                ref={virtualizer.measureElement}
                data-index={item.index}
                className="st-hierarchy__line st-hierarchy__line--status"
                style={style}
              >
                <Localized id={line.kind === "failed" ? "hierarchy-failed" : "loading"} />
              </div>
            );
          }
          const { row } = line;
          const rowDetails = detailsOf.get(termKey(row.term));
          const label =
            (rowDetails && bestByLanguage(rowDetails.labels)?.value) ??
            row.sortLabel ??
            localName(row.term);
          const content = (
            <>
              <span className="st-hierarchy__label" title={row.term.value}>
                {label}
              </span>
              {rowDetails && rowDetails.count > 0 && (
                <span className="st-tree__count">{rowDetails.count}</span>
              )}
            </>
          );
          return (
            <div
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              className="st-hierarchy__line"
              style={style}
            >
              {row.hasChildren ? (
                <Localized
                  id={open.has(line.key) ? "hierarchy-collapse" : "hierarchy-expand"}
                  attrs={{ "aria-label": true }}
                >
                  <button
                    type="button"
                    className="st-hierarchy__toggle"
                    aria-expanded={open.has(line.key)}
                    onClick={() => toggle(line.key)}
                  />
                </Localized>
              ) : (
                <span className="st-hierarchy__toggle" />
              )}
              <NavLink
                to={resourcePath(termToSegment(row.term, dataModel))}
                className="st-hierarchy__item"
              >
                {content}
              </NavLink>
            </div>
          );
        })}
      </div>
    </div>
  );
}
