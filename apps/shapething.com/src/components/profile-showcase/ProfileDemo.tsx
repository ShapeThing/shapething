// The demo of a profile showcase (ProfileShowcase.astro): a resource in a form read from an
// application profile, beside the RDF that form writes, updated on every change. The data lives in
// one store that the renderer edits in place (makeReactive), so the panel reads the same triples the
// form does.
import { write } from "@jeswr/pretty-turtle";
import { ShaclRenderer, makeReactive } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import type { Term } from "@rdfjs/types";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { highlightTurtle } from "./highlightTurtle";
import { useEffect, useMemo, useRef, useState } from "react";

const { namedNode } = DataFactory;

export type ProfileDemoProps = {
  // The profile, and the files with how this site shows it: all merged into the shapes graph.
  shapes: string[];
  // The Turtle file with the data, and the resource in it the form is for.
  data: string;
  focusNode: string;
  // The node shapes of the form: more than one when a profile builds on another, such as a national
  // profile whose shapes only add to the European ones.
  nodeShapes: string[];
  // Prefixes for the RDF panel.
  prefixes: Record<string, string>;
  interfaceLanguage?: string;
  contentLanguage?: string;
  contentLanguages?: string[];
};

type Mode = "edit" | "view";

// A store that tells when a triple is added or removed, made reactive so the renderer edits it as it is.
async function loadStore(data: string, onWrite: () => void) {
  const url = new URL(data, location.href);
  const turtle = await (await fetch(url)).text();
  const store = RdfStore.createDefault();
  for (const quad of new Parser({ baseIRI: url.href }).parse(turtle)) store.addQuad(quad);
  const addQuad = store.addQuad.bind(store);
  const removeQuad = store.removeQuad.bind(store);
  store.addQuad = (quad) => {
    const added = addQuad(quad);
    onWrite();
    return added;
  };
  store.removeQuad = (quad) => {
    const removed = removeQuad(quad);
    onWrite();
    return removed;
  };
  return makeReactive(store);
}

type DiffLine = { line: string; change?: "added" | "removed" };

// A line diff (longest common subsequence): a few hundred lines at most, so the table is small.
function diffLines(before: string[], after: string[]): DiffLine[] {
  if (!before.length) return after.map((line) => ({ line }));
  const common = Array.from({ length: before.length + 1 }, () =>
    new Array<number>(after.length + 1).fill(0),
  );
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      common[i][j] =
        before[i] === after[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      out.push({ line: after[j] });
      i++;
      j++;
    } else if (i < before.length && (j === after.length || common[i + 1][j] >= common[i][j + 1])) {
      // A removed line first, above the line that took its place.
      out.push({ line: before[i++], change: "removed" });
    } else {
      out.push({ line: after[j++], change: "added" });
    }
  }
  // Blank lines that moved are no change worth marking.
  return out
    .filter(({ line, change }) => !(change === "removed" && !line.trim()))
    .map((entry) => (entry.line.trim() ? entry : { line: entry.line }));
}

export default function ProfileDemo({
  shapes,
  data,
  focusNode,
  nodeShapes,
  prefixes,
  interfaceLanguage,
  contentLanguage,
  contentLanguages,
}: ProfileDemoProps) {
  const [mode, setMode] = useState<Mode>("edit");
  const [store, setStore] = useState<RdfStore>();
  const [turtle, setTurtle] = useState("");
  const [initial, setInitial] = useState<string[]>([]);
  const pending = useRef<number>(undefined);

  const shapesGraph = useMemo(() => shapes.map((url) => new URL(url, location.href)), [shapes]);

  useEffect(() => {
    let current: RdfStore | undefined;
    let cancelled = false;
    // In a fixed order, that of the data when it was loaded: a store keeps a triple that was removed
    // and added again at its end, which would move its line and show a change that isn't one.
    let rank = new Map<string, number>();
    const rankOf = (term: Term) => rank.get(term.value) ?? Number.MAX_SAFE_INTEGER;
    const turtleOf = (store: RdfStore) =>
      write(
        store
          .getQuads()
          .sort(
            (a, b) =>
              rankOf(a.subject) - rankOf(b.subject) ||
              rankOf(a.predicate) - rankOf(b.predicate) ||
              rankOf(a.object) - rankOf(b.object) ||
              a.object.value.localeCompare(b.object.value),
          ),
        { prefixes },
      );
    // Writes come in bursts, one per triple: the panel is written again once they settle.
    const onWrite = () => {
      window.clearTimeout(pending.current);
      pending.current = window.setTimeout(async () => {
        if (current && !cancelled) setTurtle(await turtleOf(current));
      }, 80);
    };
    loadStore(data, onWrite).then(async (loaded) => {
      if (cancelled) return;
      current = loaded;
      rank = new Map();
      for (const quad of loaded.getQuads()) {
        for (const term of [quad.subject, quad.predicate, quad.object])
          if (!rank.has(term.value)) rank.set(term.value, rank.size);
      }
      const text = await turtleOf(loaded);
      setInitial(text.split("\n"));
      setTurtle(text);
      setStore(loaded);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(pending.current);
    };
  }, [data, prefixes]);

  // The lines now against those when the demo started: a removed line stays, struck through, where it was.
  const diff = useMemo(() => diffLines(initial, turtle.split("\n")), [initial, turtle]);

  // The first change after an edit is scrolled into the panel's view.
  const panel = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const first = panel.current?.querySelector<HTMLElement>(".is-added, .is-removed");
    if (!panel.current || !first) return;
    const top = first.offsetTop - panel.current.offsetTop;
    if (
      top < panel.current.scrollTop ||
      top > panel.current.scrollTop + panel.current.clientHeight - first.offsetHeight
    ) {
      panel.current.scrollTo({ top: top - panel.current.clientHeight / 3, behavior: "smooth" });
    }
  }, [diff]);

  return (
    <div className="profile-demo">
      <div className="profile-demo__form">
        <div className="profile-demo__bar">
          <div className="profile-demo__modes" role="group" aria-label="Mode">
            {(["edit", "view"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {value === "edit" ? "Edit" : "View"}
              </button>
            ))}
          </div>
        </div>
        {store ? (
          <ShaclRenderer
            key={mode}
            mode={mode}
            enableInterfaceLanguageSwitcher={false}
            enableWidgetSwitching={false}
            interfaceLanguage={interfaceLanguage}
            contentLanguage={contentLanguage}
            contentLanguages={contentLanguages}
            shapesGraph={shapesGraph}
            // Profiles import the vocabularies they use, whose servers a browser often may not fetch
            // from (no CORS). The profile itself has every label and rule the form needs.
            enableOwlImports={false}
            dataGraph={store}
            focusNode={namedNode(focusNode)}
            nodeShapes={nodeShapes.map((iri) => namedNode(iri))}
          />
        ) : (
          <p className="profile-demo__loading">Loading the profile…</p>
        )}
      </div>

      <aside className="profile-demo__rdf" aria-label="The RDF of this resource">
        <header>
          <h2>The RDF it writes</h2>
          <p>Every change in the form is a change in these triples.</p>
        </header>
        <pre ref={panel}>
          {diff.map(({ line, change }, index) => (
            <span
              key={`${index}-${change}-${line}`}
              className={change ? `line is-${change}` : "line"}
            >
              {change === "removed" ? line : highlightTurtle(line)}
              {"\n"}
            </span>
          ))}
        </pre>
      </aside>
    </div>
  );
}
