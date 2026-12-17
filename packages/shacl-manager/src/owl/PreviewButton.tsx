import { Localized } from "@fluent/react";
import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { owl, rdf, rdfs, sh, ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { Fragment, use, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { useRendererSettings } from "../app/rendererProps.ts";
import { LanguagesContext, termTitle, useTermLabel } from "../app/termLabel.ts";
import { placementOf } from "../app/navigation/navigation.ts";
import { subjectPath } from "../app/paths.ts";
import { termToSegment } from "../data-model/segments.ts";
import { classShapes } from "./classShapes.ts";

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
  const { store } = useDataModel();
  const vocabularies = useVocabularies();
  const nodeShapes = useMemo(() => classShapes(store, term), [store, term]);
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
// that applies to it (classShapes): when there are others, the dialog switches between this shape
// alone and that whole form, on the same example. Only shown when the shape has property shapes,
// since without them there is nothing to generate.
export function ShapePreviewButton({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const only = useMemo(() => [term], [term]);
  const form = useMemo(() => formOf(store, term), [store, term]);
  if (!store.getQuads(term, sh("property")).length) return null;
  return (
    <PreviewDialogButton
      term={term}
      nodeShapes={only}
      label="preview-shape"
      {...(form.nodeShapes.length > 1 && { form })}
    />
  );
}

// The classes the shape targets (sh:targetClass, or itself when it is a class too) and every shape
// a form for their instances merges, this one first.
function formOf(store: RdfStore, shape: Resource): Form {
  const targets = store.getQuads(shape, sh("targetClass")).map(({ object }) => object);
  const isClass =
    store.getQuads(shape, rdf("type"), owl("Class")).length > 0 ||
    store.getQuads(shape, rdf("type"), rdfs("Class")).length > 0;
  if (isClass) targets.push(shape);
  const shapes = new Map<string, Quad_Subject>([[termKey(shape), shape]]);
  for (const target of targets) {
    for (const other of classShapes(store, target)) shapes.set(termKey(other), other);
  }
  const [type] = targets;
  return {
    nodeShapes: [...shapes.values()],
    ...(targets.length === 1 && (type.termType === "NamedNode" || type.termType === "BlankNode")
      ? { type: type as Resource }
      : {}),
  };
}

// The whole form a shape is part of: its shapes, and the class its example is an instance of.
type Form = { nodeShapes: Quad_Subject[]; type?: Resource };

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const termLabel = useTermLabel();
  const id = useId();
  const [tab, setTab] = useState<Tab>("view");
  // This shape alone, or the whole form it is part of.
  const [whole, setWhole] = useState(false);
  const shown = form && whole ? form.nodeShapes : nodeShapes;
  // One example for both: generated from the whole form, so switching shows what the other shapes
  // add to it.
  const generated = useGenerated(form?.nodeShapes ?? nodeShapes, form ? form.type : type);
  const preview = generated && "focusNode" in generated ? generated : undefined;
  // An edit replaces the generated data, so the View tab shows it too.
  const [edited, setEdited] = useState<RdfStore>();
  const dataGraph = edited ?? preview?.dataGraph;

  const dataModel = useDataModel();
  const { store } = dataModel;
  const settings = useRendererSettings();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="st-modal st-modal--large st-preview-dialog"
      // The renderer's own modals are <dialog>s too, and their close events bubble up to here.
      onClose={(event) => event.target === dialogRef.current && onClose()}
    >
      <div className="st-modal__content">
        <header className="st-modal__header">
          <h2 className="st-modal__title">
            <Localized id="preview-title" vars={{ label: termLabel(term) }} />
          </h2>
          <Localized id="close" attrs={{ "aria-label": true }}>
            <button type="button" className="st-icon-button" onClick={onClose}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M18 6l-12 12" />
                <path d="M6 6l12 12" />
              </svg>
            </button>
          </Localized>
        </header>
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
                id={whole ? "preview-scope-form-description" : "preview-scope-shape-description"}
                vars={{ count: form.nodeShapes.length - 1 }}
              />{" "}
              {form.nodeShapes
                .filter((shape) => !shape.equals(term))
                .map((shape, index) => (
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
      </div>
    </dialog>
  );
}

// An example instance of the shapes, generated once per opening. It starts from a copy of the data
// model, so references can point at resources it already has.
function useGenerated(nodeShapes: Quad_Subject[], type?: Resource) {
  const { store } = useDataModel();
  const [language] = use(LanguagesContext);
  const [preview, setPreview] = useState<
    { focusNode: NamedNode; dataGraph: RdfStore } | { error: unknown }
  >();

  useEffect(() => {
    let current = true;
    (async () => {
      // Loaded on demand: generating brings in faker.
      const { generate } = await import("@shapething/shacl-renderer/tools");
      const focusNode = factory.namedNode(`urn:shapething:preview:${crypto.randomUUID()}`);
      const dataGraph = await generate({
        shapesGraph: store,
        dataGraph: store,
        focusNode,
        nodeShapes,
        ...(language && { contentLanguage: language }),
      });
      // generate types the instance with its shapes' target classes, which may be superclasses.
      if (type?.termType === "NamedNode") {
        dataGraph.addQuad(factory.quad(focusNode, rdf("type"), type));
      }
      if (current) setPreview({ focusNode, dataGraph });
    })().catch((error) => {
      console.error("[shacl-manager] Could not generate a preview:", error);
      if (current) setPreview({ error });
    });
    return () => {
      current = false;
    };
  }, [store, type, nodeShapes, language]);

  return preview;
}
