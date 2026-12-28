import { Localized } from "@fluent/react";
import type { Quad_Subject } from "@rdfjs/types";
import { sh } from "@shapething/shacl-renderer";
import { useMemo, type CSSProperties } from "react";
import { Link } from "react-router";
import { markOf, placementOf } from "../app/navigation/navigation.ts";
import { subjectPath } from "../app/paths.ts";
import { PrefixChip } from "../app/PrefixChip.tsx";
import { HeadingIri } from "../app/SubjectHeading.tsx";
import { termTitle, useTermLabel } from "../app/termLabel.ts";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { formShapes } from "../owl/classShapes.ts";
import { PreviewButton } from "../owl/PreviewButton.tsx";
import { listTabs } from "./listTabs.ts";
import { readTree } from "./propertyTree.ts";
import { useItemLabel } from "./subjectPages.tsx";

// A shape's page, in the origin it is declared in.
const shapePage = (dataModel: DataModel, shape: Resource) =>
  subjectPath(
    placementOf(dataModel, shape).origin ?? "imported",
    "shape",
    termToSegment(shape, dataModel),
  );

// What a form for an instance of the class shows: every shape that applies to it (formShapes)
// merged, their property shapes grouped and ordered as the form has them, each with the shape it
// comes from. Read-only: each row opens where it is edited.
export function FormPage() {
  const cls = useTermParam("class");
  const dataModel = useDataModel();
  const { store } = dataModel;
  const termLabel = useTermLabel();
  const itemLabel = useItemLabel(listTabs.properties);
  const shapes = useMemo(() => (cls ? formShapes(dataModel, cls) : []), [dataModel, cls]);

  // Each property shape with the first shape that has it.
  const sources = new Map<string, Quad_Subject>();
  for (const shape of shapes) {
    for (const { object } of store.getQuads(shape, sh("property"))) {
      if (!sources.has(termKey(object))) sources.set(termKey(object), shape);
    }
  }
  const { items } = readTree(
    shapes.flatMap((shape) => store.getQuads(shape, sh("property")).map(({ object }) => object)),
    store,
  );

  if (!cls) return null;
  const label = termLabel(cls);

  const shapeChip = (shape: Resource) => {
    const placement = placementOf(dataModel, shape);
    const mark = markOf(shape, placement, dataModel);
    return (
      <Link
        className="st-form__shape"
        to={shapePage(dataModel, shape)}
        title={termTitle(shape, dataModel)}
      >
        <span className="st-tree__icon st-tree__icon--shape" aria-hidden="true" />
        {termLabel(shape)}
        {mark && <PrefixChip mark={mark} own={placement.origin === "managed"} />}
      </Link>
    );
  };

  return (
    <section className="st-section st-form">
      <header className="st-heading">
        <ul className="st-heading__types">
          <li className="st-chip vocabulary-shacl">
            <Localized id="form-chip" />
          </li>
        </ul>
        <h2>
          <Localized id="form-title" vars={{ label }} />
        </h2>
        <div className="st-heading__actions">
          <PreviewButton term={cls} />
        </div>
        {cls.termType === "NamedNode" && <HeadingIri iri={cls.value} />}
      </header>
      <div className="st-form__body">
        <p className="st-form__intro">
          <Localized id="form-intro" vars={{ label, count: shapes.length }} />
        </p>
        <ul className="st-form__shapes">
          {shapes.map((shape) => (
            <li key={termKey(shape)}>{shapeChip(shape as Resource)}</li>
          ))}
        </ul>
        {items.length === 0 ? (
          <p>
            <Localized id="form-empty" />
          </p>
        ) : (
          <ul className="st-form__properties">
            {items.map((item) => {
              const term = item.term as Resource;
              const depth = { "--depth": item.depth } as CSSProperties;
              if (item.kind === "group") {
                return (
                  <li key={item.id} className="st-form__group" style={depth}>
                    <span className="st-tree__icon st-tree__icon--group" aria-hidden="true" />
                    {termLabel(term)}
                  </li>
                );
              }
              const source = sources.get(item.id) as Resource | undefined;
              return (
                <li key={item.id} className="st-form__property" style={depth}>
                  <Link
                    to={
                      source
                        ? `${shapePage(dataModel, source)}/properties/${termToSegment(term, dataModel)}`
                        : "."
                    }
                    title={termTitle(term, dataModel)}
                  >
                    {itemLabel(term)}
                  </Link>
                  {source && shapeChip(source)}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
