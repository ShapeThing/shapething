import { Localized } from "@fluent/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useContentLanguage } from "../app/contentLanguage.tsx";
import { useGraphTypes } from "../app/graphTypes.ts";
import { TypeMark } from "../app/SubjectHeading.tsx";
import { ExpandBelowHint } from "../app/ExpandBelowHint.tsx";
import { isExpandBelowClick } from "../app/expandBelow.ts";
import { LanguagesContext, useBestByLanguage } from "../app/termLabel.ts";
import { useTermParam } from "../app/useTermParam.ts";
import {
  ClassificationChip,
  localName,
  rdf,
  visibleClassifications,
} from "@shapething/shacl-renderer";
import { NavLink } from "react-router";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import { FolderDrag, FolderRow } from "../visualisations/FolderDrag.tsx";
import { moveToFolder, type Place } from "../visualisations/folders.ts";
import { contextScheme } from "./contextScheme.ts";
import { termToSegment } from "../data-model/segments.ts";
import { useClassLink } from "../owl/classLink.ts";
import { resourcePath } from "./ResourcePage.tsx";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { useRowDetails } from "./details.ts";
import { ancestorsOf, branchesBelow, levelOf, type HierarchyRow } from "./queries.ts";
import type { Hierarchy } from "./roles.ts";

// A level that is loading, failed, or there.
type Level = HierarchyRow[] | "loading" | "failed";

// A line of the tree as it shows: a row at its depth, or a level below an open row that is still
// loading. `key` is the row's place, the rows above it included: a node under two parents is two
// rows, opened apart.
type Line =
  // `parent`: the row it is below.
  | { kind: "row"; row: HierarchyRow; depth: number; key: string; parent?: Place }
  | { kind: "loading" | "failed"; depth: number; key: string };

const childKey = (parent: string, term: Resource) => `${parent}\u0000${termKey(term)}`;

// The data graph's nodes in the hierarchy the shapes graph's roles describe. Only the top level is
// loaded at first, a level below a row when it is opened, and only the rows on screen are built:
// their labels and counts load in batches (details.ts).
// `filter`: what the facets above it let through, a pattern over ?this (facetShape.ts).
export function HierarchyTree({ hierarchy, filter }: { hierarchy: Hierarchy; filter: string }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const commit = useCommit();
  // Folders and queries are in one tree: a mark says which a row is.
  const { isVisualisations } = useGraphTypes();
  const marksOf = (term: Resource) =>
    isVisualisations
      ? store
          .getQuads(term, rdf("type"))
          .flatMap(({ object }) =>
            object.termType === "NamedNode" ? <TypeMark key={object.value} type={object} /> : [],
          )
      : null;
  // The one concept scheme of the loaded graph, whose chip would only repeat the context (see
  // contextScheme) - left out of the rows the same way a value display leaves it out.
  const scheme = contextScheme(dataModel);
  // Likewise the one class every row is of: as an rdf:type chip it says what the tree already does.
  // With several target classes, the chip tells the rows apart.
  const hiddenClassifications = [
    ...(scheme ? [scheme] : []),
    ...(hierarchy.classes.length === 1 ? hierarchy.classes : []),
  ];
  const resolveLink = useClassLink();
  const { language: chosen } = useContentLanguage();
  const languages = use(LanguagesContext);
  const language = (chosen === "all" ? (languages[0] ?? "en") : chosen).split("-")[0]!;
  const bestByLanguage = useBestByLanguage();

  const [levels, setLevels] = useState(() => new Map<string, Level>());
  // The levels as they were before an edit, shown until they are loaded again, so the tree does not
  // blink at every edit.
  const [before, setBefore] = useState(() => new Map<string, Level>());
  const [open, setOpen] = useState(() => new Set<string>());
  // While a filter is active (the search box the facets shape, or any other facet), every branch
  // is open by default, so the rows that matched show without opening each one by hand; collapsing
  // one while that filter holds is remembered here. Cleared whenever the filter changes, so a new
  // search opens everything again.
  const [closed, setClosed] = useState(() => new Set<string>());
  const searching = filter !== "";
  const isOpen = (key: string) => (searching ? !closed.has(key) : open.has(key));
  // An edit, another language or other filters: what is open stays open, its levels load again.
  const [source, setSource] = useState({ store, hierarchy, language, filter });
  if (
    source.store !== store ||
    source.hierarchy !== hierarchy ||
    source.language !== language ||
    source.filter !== filter
  ) {
    const edited =
      source.hierarchy === hierarchy && source.language === language && source.filter === filter;
    setBefore(
      edited
        ? new Map([...before, ...[...levels].filter(([, level]) => Array.isArray(level))])
        : new Map(),
    );
    setSource({ store, hierarchy, language, filter });
    setLevels(new Map());
    setClosed(new Set());
  }

  const lines: Line[] = [];
  const missing: string[] = [];
  const walk = (key: string, depth: number, parent?: Place) => {
    const loaded = levels.get(key);
    if (loaded === undefined) missing.push(key);
    const level = loaded === undefined || loaded === "loading" ? before.get(key) : loaded;
    if (level === undefined || level === "loading" || level === "failed") {
      // Its own key: the level's is its row's.
      lines.push({ kind: level === "failed" ? "failed" : "loading", depth, key: `${key}\u0001` });
      return;
    }
    for (const row of level) {
      const rowKey = childKey(key, row.term);
      lines.push({ kind: "row", row, depth, key: rowKey, parent });
      if (row.hasChildren && isOpen(rowKey)) {
        walk(rowKey, depth + 1, { key: rowKey, term: row.term });
      }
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
          console.warn("[manager] Could not load a level of the hierarchy:", error);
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

  // The open resource shows: the branches above it open, and its own, each time another one is
  // opened; after that they open and close as any other.
  const active = useTermParam("resource");
  const activeKey = active && termKey(active);
  // The row to scroll to, once the levels above it are loaded.
  const [scrollTo, setScrollTo] = useState<string>();
  const reveal = useEffectEvent(async (isCurrent: () => boolean) => {
    if (!active) return;
    // Already there, such as the row that was clicked: a node under two parents stays at that one.
    const shown = lines.filter(
      ({ kind, key }) => kind === "row" && key.endsWith(`\u0000${activeKey}`),
    );
    let keys = shown.map(({ key }) => key);
    if (keys.length === 0) {
      const above = await ancestorsOf(store, hierarchy, active);
      if (!isCurrent()) return;
      let key = "";
      keys = [...above, active].map((term) => (key = childKey(key, term)));
      setScrollTo(key);
    }
    setOpen((open) => new Set([...open, ...keys]));
  });
  useEffect(() => {
    let current = true;
    reveal(() => current).catch((error) =>
      console.warn("[manager] Could not show the open resource in the hierarchy:", error),
    );
    return () => {
      current = false;
    };
  }, [activeKey]);
  const scrollIndex = scrollTo ? lines.findIndex(({ key }) => key === scrollTo) : -1;
  useEffect(() => {
    if (scrollIndex < 0) return;
    virtualizer.scrollToIndex(scrollIndex);
    setScrollTo(undefined);
  }, [scrollIndex, virtualizer]);

  const items = virtualizer.getVirtualItems();
  const onScreen = items.flatMap(({ index }) => {
    const line = lines[index]!;
    return line.kind === "row" ? [line.row.term] : [];
  });
  const details = useRowDetails(store, hierarchy, onScreen);
  const detailsOf = new Map(onScreen.map((term, index) => [termKey(term), details[index]]));

  const toggle = (key: string) => {
    // While a filter holds, everything starts open, so a click closes (or reopens, for one already
    // closed) just that branch - remembered in `closed`, not `open`, which applies again once the
    // filter clears.
    if (searching) {
      setClosed((closed) => {
        const next = new Set(closed);
        if (!next.delete(key)) next.add(key);
        return next;
      });
      return;
    }
    setOpen((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  // The row and everything below it.
  const expandBelow = async (key: string, term: Resource) => {
    if (searching) {
      // All open but what was closed since.
      setClosed(
        (closed) =>
          new Set(
            [...closed].filter((other) => other !== key && !other.startsWith(`${key}\u0000`)),
          ),
      );
      return;
    }
    const branches = await branchesBelow(store, hierarchy, filter, term).catch((error) => {
      console.warn("[manager] Could not open everything below a row:", error);
      return [];
    });
    setOpen(
      (open) => new Set([...open, key, ...branches.map((path) => path.reduce(childKey, key))]),
    );
  };

  const move = (term: Resource, folder: Place | undefined) => {
    commit(moveToFolder(dataModel, term, folder?.term));
    // It shows where it went.
    if (folder) setOpen((open) => new Set(open).add(folder.key));
  };

  const tree = (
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
          // The renderer's own classification chips (see its ClassificationChip), sorted by the
          // label they show so the same value stays in the same place across loads. Beside the row's
          // link, each a link of its own to its value's page, as on a resource page; so without the
          // chip's own IRI link.
          const classifications = visibleClassifications(
            (rowDetails?.classifications ?? [])
              .map(({ term, labels }) => ({
                term,
                label: bestByLanguage(labels)?.value ?? localName(term) ?? term.value,
              }))
              .sort((a, b) => a.label.localeCompare(b.label)),
            hiddenClassifications,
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
                <ExpandBelowHint>
                  <Localized
                    id={isOpen(line.key) ? "hierarchy-collapse" : "hierarchy-expand"}
                    attrs={{ "aria-label": true }}
                  >
                    <button
                      type="button"
                      className="st-hierarchy__toggle"
                      aria-expanded={isOpen(line.key)}
                      onClick={(event) => {
                        if (isExpandBelowClick(event)) void expandBelow(line.key, row.term);
                        else toggle(line.key);
                      }}
                    />
                  </Localized>
                </ExpandBelowHint>
              ) : (
                <span className="st-hierarchy__toggle" />
              )}
              <Item
                {...(isVisualisations && {
                  folderRow: {
                    row: { key: line.key, term: row.term },
                    parent: line.parent,
                    label: label ?? row.term.value,
                    marks: marksOf(row.term),
                    // Not while a filter hides where things are.
                    movable: !searching,
                  },
                })}
              >
                {marksOf(row.term)}
                <NavLink
                  to={resourcePath(termToSegment(row.term, dataModel))}
                  className="st-hierarchy__label"
                  title={row.term.value}
                >
                  {label}
                </NavLink>
                {classifications.map((classification) => {
                  const { term } = classification;
                  const chip = (
                    <ClassificationChip classification={classification} iriLink={false} />
                  );
                  return term.termType === "NamedNode" ? (
                    <a
                      key={termKey(term)}
                      className="st-hierarchy__chip"
                      href={term.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={term.value}
                      {...resolveLink(term.value)}
                    >
                      {chip}
                    </a>
                  ) : (
                    <span key={termKey(term)} className="st-hierarchy__chip">
                      {chip}
                    </span>
                  );
                })}
              </Item>
            </div>
          );
        })}
      </div>
    </div>
  );
  return isVisualisations ? <FolderDrag onMove={move}>{tree}</FolderDrag> : tree;
}

// A row's box: one that moves between folders, in a graph of saved queries.
function Item({
  folderRow,
  children,
}: {
  folderRow?: Omit<ComponentProps<typeof FolderRow>, "children">;
  children: ReactNode;
}) {
  return folderRow ? (
    <FolderRow {...folderRow}>{children}</FolderRow>
  ) : (
    <div className="st-hierarchy__item">{children}</div>
  );
}
