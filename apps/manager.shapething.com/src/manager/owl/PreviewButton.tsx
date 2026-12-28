import { Localized } from "@fluent/react";
import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { owl, rdf, rdfs, sh, ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Fragment, use, useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { isDeactivated } from "../data-model/editGraphs.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { Dialog, DialogActions } from "../app/Dialog.tsx";
import { useRendererSettings } from "../app/rendererProps.ts";
import { LanguagesContext, termTitle, useTermLabel } from "../app/termLabel.ts";
import { placementOf } from "../app/navigation/navigation.ts";
import { subjectPath } from "../app/paths.ts";
import { termToSegment } from "../data-model/segments.ts";
import { formShapes } from "./classShapes.ts";
import { linkedResources } from "./linkedResources.ts";
import { RunQueryContext } from "../visualisations/runQuery.ts";

type Tab = "view" | "edit";
// Labels are message ids.
const tabs: { value: Tab; label: string }[] = [
  { value: "view", label: "preview-view" },
  { value: "edit", label: "preview-edit" },
];

// Opens an example instance of the class, generated from all the shapes that apply to it. Only
// shown when those shapes have a property shape between them: without one there is nothing to
// generate (as for ShapePreviewButton). Shapes are SHACL: none without a sh:ShapesGraph.
export function PreviewButton({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const vocabularies = useVocabularies();
  const nodeShapes = useMemo(() => formShapes(dataModel, term), [dataModel, term]);
  if (!vocabularies.shacl) return null;
  if (!nodeShapes.some((shape) => store.getQuads(shape, sh("property")).length)) return null;
  return (
    <PreviewDialogButton
      term={term}
      nodeShapes={nodeShapes}
      type={term}
      label="preview-all"
      count={nodeShapes.length}
    />
  );
}

// Opens an example instance of this shape. A form for an instance of its class merges every shape
// that applies to it (formShapes): when there are others, the dialog switches between this shape
// alone and that whole form, on the same example. Only shown when the shape has property shapes,
// since without them there is nothing to generate.
export function ShapePreviewButton({ term }: { term: Resource }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const only = useMemo(() => [term], [term]);
  const form = useMemo(() => formOf(dataModel, term), [dataModel, term]);
  if (!store.getQuads(term, sh("property")).length) return null;
  return (
    <PreviewDialogButton
      term={term}
      nodeShapes={only}
      label="preview-shape"
      {...(form.exampleShapes.length > 1 && { form })}
    />
  );
}

// The classes the shape targets (sh:targetClass, or itself when it is a class too) and every shape
// a form for their instances merges, this one first unless it is deactivated.
function formOf(dataModel: DataModel, shape: Resource): Form {
  const { store } = dataModel;
  const targets = store.getQuads(shape, sh("targetClass")).map(({ object }) => object);
  const isClass =
    store.getQuads(shape, rdf("type"), owl("Class")).length > 0 ||
    store.getQuads(shape, rdf("type"), rdfs("Class")).length > 0;
  if (isClass) targets.push(shape);
  const shapes = new Map<string, Quad_Subject>([[termKey(shape), shape]]);
  for (const target of targets) {
    for (const other of formShapes(dataModel, target)) shapes.set(termKey(other), other);
  }
  const [type] = targets;
  const exampleShapes = [...shapes.values()];
  return {
    nodeShapes: isDeactivated(dataModel, shape) ? exampleShapes.slice(1) : exampleShapes,
    exampleShapes,
    ...(targets.length === 1 && (type.termType === "NamedNode" || type.termType === "BlankNode")
      ? { type: type as Resource }
      : {}),
  };
}

// The whole form a shape is part of: its shapes, those its example is generated from (the shape
// itself too when it is deactivated, to show it alone), and the class the example is an instance of.
type Form = { nodeShapes: Quad_Subject[]; exampleShapes: Quad_Subject[]; type?: Resource };

type PreviewDialogButtonProps = {
  term: Resource;
  nodeShapes: Quad_Subject[];
  // The class the example is an instance of, when it is not one of the shapes' target classes.
  type?: Resource;
  // A message id.
  label: string;
  // Shown after the label, like a tab's count: how many shapes the preview is generated from.
  count?: number;
  // The whole form `nodeShapes` are part of, to switch to (ShapePreviewButton).
  form?: Form;
};

function PreviewDialogButton({
  term,
  nodeShapes,
  type,
  label,
  count,
  form,
}: PreviewDialogButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="st-button" onClick={() => setOpen(true)}>
        <Localized id={label} />
        {count !== undefined && (
          <>
            {" "}
            <span className="st-manager__tab-count">{count}</span>
          </>
        )}
      </button>
      {open && (
        <PreviewDialog
          term={term}
          nodeShapes={nodeShapes}
          type={type}
          form={form}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

type PreviewDialogProps = Omit<PreviewDialogButtonProps, "label" | "count"> & {
  onClose: () => void;
};

function PreviewDialog({ term, nodeShapes, type, form, onClose }: PreviewDialogProps) {
  const termLabel = useTermLabel();
  const id = useId();
  const [tab, setTab] = useState<Tab>("view");
  // This shape alone, or the whole form it is part of.
  const [whole, setWhole] = useState(false);
  const shown = form && whole ? form.nodeShapes : nodeShapes;
  const others = form?.nodeShapes.filter((shape) => !shape.equals(term)) ?? [];
  const merged = form?.nodeShapes.length !== others.length;
  // One example for both: generated from the whole form, so switching shows what the other shapes
  // add to it.
  const generated = useGenerated(form?.exampleShapes ?? nodeShapes, form ? form.type : type);
  const preview = generated && "focusNode" in generated ? generated : undefined;
  // An edit replaces the generated data, so the View tab shows it too.
  const [edited, setEdited] = useState<RdfStore>();
  const dataGraph = edited ?? preview?.dataGraph;

  const dataModel = useDataModel();
  const { store } = dataModel;
  const settings = useRendererSettings();

  return (
    <Dialog
      title={<Localized id="preview-title" vars={{ label: termLabel(term) }} />}
      size="large"
      className="st-preview-dialog"
      onClose={onClose}
    >
      {form && (
        <div className="st-preview-dialog__scope">
          <div className="st-preview-dialog__switch" role="group">
            <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>
              <Localized id="preview-scope-shape" />
            </button>
            <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>
              <Localized id="preview-scope-form" />{" "}
              <span className="st-manager__tab-count">{form.nodeShapes.length}</span>
            </button>
          </div>
          <p>
            <Localized
              id={
                !whole
                  ? "preview-scope-shape-description"
                  : merged
                    ? "preview-scope-form-description"
                    : "preview-scope-form-without-description"
              }
              vars={{ count: others.length }}
            />{" "}
            {others.map((shape, index) => (
              <Fragment key={termKey(shape)}>
                {index > 0 && ", "}
                <Link
                  to={subjectPath(
                    placementOf(dataModel, shape as Resource).origin ?? "imported",
                    "shape",
                    termToSegment(shape as Resource, dataModel),
                  )}
                  title={termTitle(shape as Resource, dataModel)}
                  onClick={onClose}
                >
                  {termLabel(shape as Resource)}
                </Link>
              </Fragment>
            ))}
            .
          </p>
        </div>
      )}
      <nav className="st-section__tabs" role="tablist">
        {tabs.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${id}-${value}`}
            aria-controls={`${id}-panel`}
            aria-selected={tab === value}
            onClick={() => setTab(value)}
          >
            <Localized id={label} />
          </button>
        ))}
      </nav>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="st-preview-dialog__panel"
      >
        {generated && "error" in generated ? (
          <p>
            <Localized id="preview-error" vars={{ error: String(generated.error) }} />
          </p>
        ) : !preview || !dataGraph ? (
          <p>
            <Localized id="preview-generating" />
          </p>
        ) : (
          <ShaclRenderer
            key={`${tab} ${whole}`}
            {...settings}
            // What the shapes show, not what else the example holds: the other shapes' values
            // would show without them otherwise.
            enableMissingShapesGeneration={false}
            shapesGraph={store}
            nodeShapes={shown}
            dataGraph={dataGraph}
            focusNode={preview.focusNode}
            {...(tab === "view"
              ? { mode: "view", viewModeLabelLayout: "columns" }
              : {
                  mode: "edit",
                  onSubmit: (result) => {
                    setEdited(result.dataGraph);
                    setTab("view");
                  },
                })}
          />
        )}
      </div>
      <DialogActions cancel={<Localized id="close-button" />} />
    </Dialog>
  );
}

// An example instance of the shapes, generated once per opening. It starts from a copy of the data
// model and the resources of the dataset the shapes can link to, so links point at something real.
function useGenerated(nodeShapes: Quad_Subject[], type?: Resource) {
  const { store } = useDataModel();
  const languages = use(LanguagesContext);
  const [language] = languages;
  const runQuery = use(RunQueryContext);
  const [preview, setPreview] = useState<
    { focusNode: NamedNode; dataGraph: RdfStore } | { error: unknown }
  >();

  // The host may give another runQuery with each render: that is no reason for another example.
  const linkedTo = useEffectEvent(async () => {
    if (!runQuery) return [];
    try {
      return await linkedResources(store, nodeShapes, runQuery, languages);
    } catch (error) {
      // There is still an example then, with fewer links.
      console.warn("[manager] Could not read what a preview can link to:", error);
      return [];
    }
  });

  useEffect(() => {
    let current = true;
    (async () => {
      // Loaded on demand: generating brings in faker.
      const { generate } = await import("@shapething/shacl-renderer/tools");
      const focusNode = factory.namedNode(`urn:shapething:preview:${crypto.randomUUID()}`);
      const linked = await linkedTo();
      const dataGraph = await generate({
        shapesGraph: store,
        dataGraph: [...store.getQuads(), ...linked],
        focusNode,
        nodeShapes,
        // The store already holds every import (as in useRendererSettings).
        enableOwlImports: false,
        ...(language && { contentLanguage: language }),
      });
      // generate types the instance with its shapes' target classes, which may be superclasses.
      if (type?.termType === "NamedNode") {
        dataGraph.addQuad(factory.quad(focusNode, rdf("type"), type));
      }
      if (current) setPreview({ focusNode, dataGraph });
    })().catch((error) => {
      console.error("[manager] Could not generate a preview:", error);
      if (current) setPreview({ error });
    });
    return () => {
      current = false;
    };
  }, [store, type, nodeShapes, language]);

  return preview;
}
