import { Localized } from "@fluent/react";
import type { NamedNode, Quad_Subject } from "@rdfjs/types";
import { rdf, sh, ShaclRenderer } from "@shapething/shacl-renderer";
import { RdfStore } from "rdf-stores";
import { use, useEffect, useId, useMemo, useRef, useState } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { useRendererSettings } from "../app/rendererProps.ts";
import { LanguagesContext, useTermLabel } from "../app/termLabel.ts";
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

// Opens an example instance generated from this shape alone. Only shown when the shape has property
// shapes, since without them there is nothing to generate.
export function ShapePreviewButton({ term }: { term: Resource }) {
  const { store } = useDataModel();
  const only = useMemo(() => [term], [term]);
  if (!store.getQuads(term, sh("property")).length) return null;
  return <PreviewDialogButton term={term} nodeShapes={only} label="preview-shape-only" />;
}

type PreviewDialogButtonProps = {
  term: Resource;
  nodeShapes: Quad_Subject[];
  // The class the example is an instance of, when it is not one of the shapes' target classes.
  type?: Resource;
  // A message id.
  label: string;
  // Shown after the label, like a tab's count: how many shapes the preview is generated from.
  count?: number;
};

function PreviewDialogButton({ term, nodeShapes, type, label, count }: PreviewDialogButtonProps) {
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
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

type PreviewDialogProps = Omit<PreviewDialogButtonProps, "label" | "count"> & {
  onClose: () => void;
};

function PreviewDialog({ term, nodeShapes, type, onClose }: PreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const termLabel = useTermLabel();
  const id = useId();
  const [tab, setTab] = useState<Tab>("view");
  const generated = useGenerated(nodeShapes, type);
  const preview = generated && "focusNode" in generated ? generated : undefined;
  // An edit replaces the generated data, so the View tab shows it too.
  const [edited, setEdited] = useState<RdfStore>();
  const dataGraph = edited ?? preview?.dataGraph;

  const { store } = useDataModel();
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
              key={tab}
              {...settings}
              shapesGraph={store}
              nodeShapes={nodeShapes}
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
      const dataGraph = RdfStore.createDefault();
      for (const quad of store.getQuads()) dataGraph.addQuad(quad);
      await generate({
        shapesGraph: store,
        dataGraph,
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
