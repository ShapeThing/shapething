import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { Suspense, useEffect, useRef, useState } from "react";
import { useDataModel } from "../../data-model/dataModelContext.ts";
import { isDeprecated } from "../../data-model/deprecated.ts";
import { constrainingShapes } from "../../data-model/fromOntology.ts";
import { termKey, type Resource } from "../../data-model/rdf.ts";
import type { TreeNode } from "../../data-model/tree.ts";
import { useClassPropertyTree, useInheritedPropertyTrees } from "../../owl/propertyIndex.ts";
import { termTitle, useTermLabel } from "../termLabel.ts";
import "./createShape.css";

type CreateShapeProps = {
  term: Resource;
  onCreate: (properties: NamedNode[]) => void;
  onClose: () => void;
};

// Asks which of the class's properties its new shape gets.
export function CreateShapeDialog(props: CreateShapeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const termLabel = useTermLabel();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="st-modal st-confirm st-create-shape" onClose={props.onClose}>
      <div className="st-modal__content">
        <header className="st-modal__header">
          <h2 className="st-modal__title">
            <Localized id="create-shape-title" vars={{ label: termLabel(props.term) }} />
          </h2>
        </header>
        <Suspense
          fallback={
            <p>
              <Localized id="class-properties-loading" />
            </p>
          }
        >
          <PropertyChoice {...props} onClose={() => dialog.current?.close()} />
        </Suspense>
      </div>
    </dialog>
  );
}

// The properties of the class, or those inherited from the superclass `from`.
type Group = { from?: Resource; properties: NamedNode[] };

// The class's own properties, checked to start with, then the inherited ones per superclass, as its
// Properties tab lists them. Not those a shape has already (constrainingShapes): only their number.
function PropertyChoice({ term, onCreate, onClose }: CreateShapeProps) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const own = useClassPropertyTree(term);
  const inherited = useInheritedPropertyTrees(term);

  // Once each: a sub-property is under each of its super-properties.
  const seen = new Set<string>();
  let covered = 0;
  const collect = (nodes: TreeNode[]): NamedNode[] =>
    nodes.flatMap(({ term: property, children }) => {
      if (property.termType !== "NamedNode" || seen.has(termKey(property))) return [];
      seen.add(termKey(property));
      const known = constrainingShapes(dataModel, term, property).length > 0;
      if (known) covered++;
      return [...(known ? [] : [property]), ...collect(children)];
    });
  const groups: Group[] = [
    { properties: collect(own) },
    ...inherited.map(({ from, nodes }) => ({ from, properties: collect(nodes) })),
  ].filter(({ properties }) => properties.length > 0);
  const all = groups.flatMap(({ properties }) => properties);

  const [checked, setChecked] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        groups
          .filter(({ from }) => !from)
          .flatMap(({ properties }) => properties)
          .filter((property) => !isDeprecated(dataModel, property))
          .map(termKey),
      ),
  );
  const check = (properties: NamedNode[], on: boolean) =>
    setChecked((current) => {
      const next = new Set(current);
      for (const property of properties) {
        if (on) next.add(termKey(property));
        else next.delete(termKey(property));
      }
      return next;
    });
  const chosen = all.filter((property) => checked.has(termKey(property)));

  return (
    <form
      className="st-create-shape__form"
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
        onCreate(chosen);
      }}
    >
      <p>
        <Localized id={all.length > 0 ? "create-shape-description" : "create-shape-none"} />
      </p>
      {all.length > 0 && (
        <>
          <label className="st-create-shape__all">
            <CheckAll properties={all} checked={checked} onCheck={check} />
            <Localized id="create-shape-all" />
            <span className="st-create-shape__count">
              <Localized
                id="create-shape-selected"
                vars={{ selected: chosen.length, total: all.length }}
              />
            </span>
          </label>
          <div className="st-create-shape__properties">
            {groups.map(({ from, properties }) => (
              <section key={from ? termKey(from) : ""}>
                {/* A single group of its own needs no name: "All properties" says it. */}
                {(from || groups.length > 1) && (
                  <h3>
                    <label>
                      <CheckAll properties={properties} checked={checked} onCheck={check} />
                      {from ? (
                        <Localized
                          id="class-properties-inherited"
                          vars={{ class: termLabel(from) }}
                          elems={{ superclass: <span className="st-create-shape__class" /> }}
                        >
                          <span />
                        </Localized>
                      ) : (
                        <Localized id="create-shape-own" />
                      )}
                    </label>
                  </h3>
                )}
                <ul>
                  {properties.map((property) => (
                    <li key={termKey(property)}>
                      <label title={termTitle(property, dataModel)}>
                        <input
                          type="checkbox"
                          checked={checked.has(termKey(property))}
                          onChange={(event) => check([property], event.currentTarget.checked)}
                        />
                        {termLabel(property)}
                        {isDeprecated(dataModel, property) && (
                          <span className="st-create-shape__count">
                            <Localized id="term-deprecated" />
                          </span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      {covered > 0 && (
        <p className="st-create-shape__covered">
          <Localized id="create-shape-covered" vars={{ count: covered }} />
        </p>
      )}
      <footer className="st-confirm__actions">
        <button type="button" className="st-button" onClick={onClose}>
          <Localized id="cancel" />
        </button>
        <button type="submit" className="st-button st-button--primary">
          <Localized id="create-shape">
            <span />
          </Localized>
        </button>
      </footer>
    </form>
  );
}

// Checks or unchecks all of `properties`; half checked when only some are.
function CheckAll({
  properties,
  checked,
  onCheck,
}: {
  properties: NamedNode[];
  checked: ReadonlySet<string>;
  onCheck: (properties: NamedNode[], on: boolean) => void;
}) {
  const count = properties.filter((property) => checked.has(termKey(property))).length;
  const all = count === properties.length;
  return (
    <input
      type="checkbox"
      checked={all}
      ref={(input) => {
        if (input) input.indeterminate = count > 0 && !all;
      }}
      onChange={() => onCheck(properties, !all)}
    />
  );
}
