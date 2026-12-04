import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import type { Resource } from "../data-model/rdf.ts";
import { describe, toTurtle } from "../data-model/turtle.ts";
import { ownLabel, sourceLabel } from "./navigation/navigation.ts";
import { useTermLabel } from "./termLabel.ts";
import { TurtleCode } from "./TurtleCode.tsx";

// What a Turtle view shows: one node as each graph describes it, or the data model's whole own graph.
export type TurtleScope = "node" | "graph";

type Section = { graph: NamedNode; turtle: string };

// The node's description per graph that says anything about it, the data model's own first.
function sections(dataModel: DataModel, term: Resource, scope: TurtleScope) {
  const { store, dataModelIRI, importedGraphIRIs, prefixes } = dataModel;
  const graphs = scope === "graph" ? [dataModelIRI] : [dataModelIRI, ...importedGraphIRIs];
  const result: Section[] = [];
  for (const graph of graphs) {
    const quads = store.getQuads(null, null, null, graph);
    const shown = scope === "graph" ? quads : describe(quads, term);
    if (shown.length) result.push({ graph, turtle: toTurtle(shown, prefixes) });
  }
  return result;
}

// Opens the node, or the data model's own graph, as Turtle: read only, to copy or download.
export function TurtleButton({ term, scope = "node" }: { term: Resource; scope?: TurtleScope }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="st-button" onClick={() => setOpen(true)}>
        <Localized id="turtle" />
      </button>
      {open && <TurtleDialog term={term} scope={scope} onClose={() => setOpen(false)} />}
    </>
  );
}

function TurtleDialog({
  term,
  scope,
  onClose,
}: {
  term: Resource;
  scope: TurtleScope;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const [copied, setCopied] = useState(false);
  const result = useMemo((): Section[] | { error: unknown } => {
    try {
      return sections(dataModel, term, scope);
    } catch (error) {
      return { error };
    }
  }, [dataModel, term, scope]);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const all = Array.isArray(result) ? result.map((section) => section.turtle).join("\n") : "";
  const copy = async () => {
    await navigator.clipboard.writeText(all);
    setCopied(true);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([all], { type: "text/turtle" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${ownLabel(dataModel) ?? "data-model"}.ttl`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <dialog ref={dialog} className="st-modal st-modal--large st-turtle" onClose={onClose}>
      <div className="st-modal__content">
        <header className="st-modal__header">
          <h2 className="st-modal__title">
            <Localized id="turtle-title" vars={{ label: termLabel(term) }} />
          </h2>
          <Localized id="close" attrs={{ "aria-label": true }}>
            <button
              type="button"
              className="st-icon-button"
              onClick={() => dialog.current?.close()}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M18 6l-12 12" />
                <path d="M6 6l12 12" />
              </svg>
            </button>
          </Localized>
        </header>
        {"error" in result ? (
          <p>
            <Localized id="turtle-error" vars={{ error: String(result.error) }} />
          </p>
        ) : (
          <div className="st-turtle__sections">
            {result.map(({ graph, turtle }) => (
              <section key={graph.value}>
                {scope === "node" && (
                  <h3 className="st-turtle__graph" title={graph.value}>
                    {graph.equals(dataModel.dataModelIRI) ? (
                      <Localized id="origin-managed" />
                    ) : (
                      sourceLabel(graph, dataModel.prefixes)
                    )}
                  </h3>
                )}
                <pre className="st-turtle__code">
                  <TurtleCode text={turtle} />
                </pre>
              </section>
            ))}
          </div>
        )}
        <footer className="st-confirm__actions">
          {scope === "graph" && (
            <button type="button" className="st-button" disabled={!all} onClick={download}>
              <Localized id="turtle-download" />
            </button>
          )}
          <button type="button" className="st-button" disabled={!all} onClick={copy}>
            <Localized id={copied ? "turtle-copied" : "turtle-copy"} />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
