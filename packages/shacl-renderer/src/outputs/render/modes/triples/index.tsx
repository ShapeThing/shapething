import type { Quad_Subject } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { clsx } from "clsx";
import { useDeferredValue, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Plus } from "@/helpers/icons.tsx";
import { termKey } from "@/helpers/termKey.ts";
import InterfaceLanguageSwitcher from "@/outputs/render/components/InterfaceLanguageSwitcher/index.tsx";
import { environmentContext } from "@/outputs/render/contexts/environmentContext.tsx";
import { undoRedoScopeContext } from "@/outputs/render/contexts/undoRedoScopeContext.tsx";
import { useAutoSubmit } from "@/outputs/render/hooks/useAutoSubmit.ts";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useReactiveRead } from "@/outputs/render/hooks/useReactiveRead.tsx";
import { useUndoRedoKeys } from "@/outputs/render/hooks/useUndoRedoKeys.ts";
import TablePager from "@/outputs/render/modes/table/TablePager.tsx";
import ResourceName from "@/outputs/render/modes/triples/ResourceName.tsx";
import TripleDraft from "@/outputs/render/modes/triples/TripleDraft.tsx";
import TripleObject from "@/outputs/render/modes/triples/TripleObject.tsx";
import type { ModeProps } from "@/outputs/render/render.tsx";
import { resolvedWidgets } from "@/preprocess/widgets.ts";
import {
  matchesSearch,
  reconcileRows,
  searchTexts,
  termText,
  tripleRows,
  type TripleRow,
} from "@/structure/tripleRows.ts";
import { tripleShapesOf } from "@/structure/tripleShapes.ts";
import "@/outputs/render/components/ResourceTable/style.css";
import "./style.css";

const DEFAULT_PAGE_SIZE = 25;

/**
 * Triples mode: every triple of dataGraph as a row, whether or not a shape covers it, a subject's
 * triples together. An object has the shui:editor edit mode would pick for it, by the shapes that
 * target its subject, or else by what its value is; a triple that is also in readOnlyGraph has its
 * viewer instead. Read from the graph itself, not through its shapes: nothing in it is left out,
 * in whatever language it is. Edits go to dataGraph, and each
 * is submitted by itself, there is no submit button. They are not validated: there is no focus node
 * whose shapes they would have to fit.
 */
export default function TriplesModeWrapper({ className }: ModeProps) {
  const environment = useEnvironment();
  const {
    shapesGraph,
    dataGraph,
    scoresGraph,
    widgets,
    namedGraph,
    importedDataGraph,
    sourcePrefixes,
    enableUndoRedo,
    onSubmit,
    pageSize = DEFAULT_PAGE_SIZE,
  } = environment;
  const baseId = useId();
  const ids = {
    subject: `${baseId}-subject`,
    predicate: `${baseId}-predicate`,
    object: `${baseId}-object`,
  };
  // The widgets are edit mode's, each showing the language of its own value: every one has a row.
  const cellEnvironment = useMemo(
    () => ({ ...environment, mode: "edit" as const, languageMode: "individual" as const }),
    [environment],
  );

  useAutoSubmit(dataGraph, importedDataGraph, onSubmit);
  const { undoRedoScope, claimUndo } = useUndoRedoKeys(dataGraph, enableUndoRedo ?? true);

  const [search, setSearch] = useState("");
  const words = useDeferredValue(search).toLowerCase().trim().replace(/\s+/g, " ");

  const known = useRef<TripleRow[]>([]);
  const rows = useReactiveRead(dataGraph, `triples@${namedGraph?.value ?? ""}`, () => {
    known.current = reconcileRows(
      known.current,
      tripleRows(dataGraph, { namedGraph, importedDataGraph }),
      words,
    );
    return known.current;
  });
  const found = useMemo(() => {
    if (!words) return rows;
    const texts = searchTexts(
      rows.map(({ triple }) => triple),
      shapesGraph,
      dataGraph,
      sourcePrefixes,
    );
    return rows.filter(
      ({ changedDuring }, index) => changedDuring === words || matchesSearch(texts[index], words),
    );
  }, [rows, words, shapesGraph, dataGraph, sourcePrefixes]);

  // Another search starts over at the first page; kept with it, as in table mode. Fewer triples
  // than before never leave an empty page.
  const [paging, setPaging] = useState({ offset: 0, words: "" });
  const wanted = paging.words === words ? paging.offset : 0;
  const offset = wanted < found.length ? wanted : 0;

  // The triple being added: about a subject in the table, or any other.
  const [draft, setDraft] = useState<{ about?: Quad_Subject }>();
  const closeDraft = () => setDraft(undefined);

  const shapes = tripleShapesOf(shapesGraph);
  const graphs = useMemo(
    () => ({
      shapesGraph: shapes.shapesGraph,
      dataGraph,
      scoresGraph,
      widgetRegistry: resolvedWidgets(widgets),
    }),
    [shapes, dataGraph, scoresGraph, widgets],
  );
  const subjects = bySubject(found.slice(offset, offset + pageSize));

  // Enter in a field writes what is typed, as leaving the field does: there is no form to submit.
  const handleEnter = (event: KeyboardEvent<HTMLElement>) => {
    const { target } = event;
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (!(target instanceof HTMLInputElement)) return;
    target.blur();
    target.focus({ preventScroll: true });
  };

  return (
    <environmentContext.Provider value={cellEnvironment}>
      <undoRedoScopeContext.Provider value={undoRedoScope}>
        <div
          // Only listens for its fields.
          role="presentation"
          className={clsx("st-table-mode st-triples-mode", className)}
          onKeyDown={handleEnter}
          onFocusCapture={claimUndo}
          onPointerDownCapture={claimUndo}
        >
          <header className="st-header">
            <InterfaceLanguageSwitcher />
          </header>
          <div className="st-triples-mode__toolbar">
            <Localized id="triples-search" attrs={{ placeholder: true, "aria-label": true }}>
              <input
                type="search"
                className="st-input"
                placeholder="Search triples"
                aria-label="Search triples"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Localized>
            <button type="button" className="st-button" onClick={() => setDraft({})}>
              <Plus />
              <Localized id="triples-add">Add triple</Localized>
            </button>
          </div>
          {found.length === 0 && !draft ? (
            <Localized id="triples-empty">
              <p className="st-table-mode__empty">No triples found</p>
            </Localized>
          ) : (
            <table className="st-resource-table st-triples-mode__table">
              <thead>
                <tr>
                  <Localized id="triples-subject">
                    <th scope="col" id={ids.subject}>
                      Subject
                    </th>
                  </Localized>
                  <Localized id="triples-predicate">
                    <th scope="col" id={ids.predicate}>
                      Predicate
                    </th>
                  </Localized>
                  <Localized id="triples-object">
                    <th scope="col" id={ids.object}>
                      Object
                    </th>
                  </Localized>
                </tr>
              </thead>
              {draft && !draft.about && (
                <tbody>
                  <TripleDraft graphs={graphs} shapes={shapes} ids={ids} onClose={closeDraft} />
                </tbody>
              )}
              {subjects.map((group) => {
                const subject = group[0].triple.subject as Quad_Subject;
                const isDrafting = draft?.about?.equals(subject) ?? false;
                return (
                  <tbody key={termKey(subject)}>
                    {group.map(({ id, triple }, index) => (
                      <tr key={id}>
                        {index === 0 && (
                          <th scope="rowgroup" rowSpan={group.length + (isDrafting ? 1 : 0)}>
                            <div className="st-triples-mode__subject">
                              <ResourceName term={subject} />
                              <Localized
                                id="triples-add-about"
                                attrs={{ title: true, "aria-label": true }}
                                vars={{ subject: termText(subject, sourcePrefixes) }}
                              >
                                <button
                                  type="button"
                                  className="st-button"
                                  onClick={() => setDraft({ about: subject })}
                                >
                                  <Plus />
                                </button>
                              </Localized>
                            </div>
                          </th>
                        )}
                        <td>
                          <ResourceName term={triple.predicate} />
                        </td>
                        <td>
                          <TripleObject
                            triple={triple}
                            graphs={graphs}
                            shapes={shapes}
                            labelledBy={ids.object}
                          />
                        </td>
                      </tr>
                    ))}
                    {isDrafting && (
                      <TripleDraft
                        about={subject}
                        graphs={graphs}
                        shapes={shapes}
                        ids={ids}
                        onClose={closeDraft}
                      />
                    )}
                  </tbody>
                );
              })}
            </table>
          )}
          <TablePager
            offset={offset}
            pageSize={pageSize}
            total={found.length}
            goTo={(offset) => setPaging({ offset, words })}
          />
        </div>
      </undoRedoScopeContext.Provider>
    </environmentContext.Provider>
  );
}

// A subject's rows are next to each other (reconcileRows).
function bySubject(rows: TripleRow[]): TripleRow[][] {
  const groups: TripleRow[][] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.[0].triple.subject.equals(row.triple.subject)) last.push(row);
    else groups.push([row]);
  }
  return groups;
}
