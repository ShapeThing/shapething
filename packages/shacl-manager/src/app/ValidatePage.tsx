import { Localized } from "@fluent/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import type { RdfStore } from "rdf-stores";
import { useEffect, useId, useState } from "react";
import { NavLink, type RouteObject } from "react-router";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { parseData, validateData, type Validation } from "../validation/validateData.ts";
import { useRendererSettings } from "./rendererProps.ts";

export const VALIDATE_PATH = "/validate";

type Outcome = Validation | { error: string; parse?: boolean };

// Data to check against the data model: pasted or opened as Turtle, validated against every
// shape of the data model and its imports, and its report shown by the renderer's report mode.
// The report follows edits to the data model.
function ValidatePage() {
  const { store } = useDataModel();
  const settings = useRendererSettings();
  const id = useId();
  const [text, setText] = useState("");
  const [data, setData] = useState<RdfStore>();
  const [outcome, setOutcome] = useState<Outcome>();

  useEffect(() => {
    if (!data) return;
    let current = true;
    validateData(store, data).then(
      (validation) => current && setOutcome(validation),
      (error: unknown) => current && setOutcome({ error: String(error) }),
    );
    return () => {
      current = false;
    };
  }, [store, data]);

  const validate = () => {
    try {
      setData(parseData(text));
    } catch (error) {
      setData(undefined);
      setOutcome({ error: String(error instanceof Error ? error.message : error), parse: true });
    }
  };

  const open = async (file: File | undefined) => {
    if (!file) return;
    setText(await file.text());
  };

  return (
    <section className="st-section st-validate">
      <h2>
        <Localized id="validate-title" />
      </h2>
      <div className="st-validate__body">
        <p className="st-validate__intro">
          <Localized id="validate-intro" />
        </p>
        <label htmlFor={`${id}-data`} className="st-validate__label">
          <Localized id="validate-data" />
        </label>
        <Localized id="validate-placeholder" attrs={{ placeholder: true }}>
          <textarea
            id={`${id}-data`}
            className="st-validate__data"
            spellCheck={false}
            rows={12}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Localized>
        <div className="st-validate__actions">
          <label className="st-button">
            <Localized id="validate-open" />
            <input
              type="file"
              accept=".ttl,.nt,text/turtle,application/n-triples"
              hidden
              onChange={(event) => {
                void open(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className="st-button st-button--primary"
            disabled={!text.trim()}
            onClick={validate}
          >
            <Localized id="validate-run" />
          </button>
        </div>
        <div aria-live="polite">
          {!outcome ? null : "error" in outcome ? (
            <p className="st-validate__error">
              <Localized
                id={outcome.parse ? "validate-parse-error" : "validate-error"}
                vars={{ error: outcome.error }}
              />
            </p>
          ) : outcome.conforms ? (
            <p className="st-validate__conforms">
              <Localized id="validate-conforms" />
            </p>
          ) : (
            <ShaclRenderer
              {...settings}
              mode="report"
              shapesGraph={store}
              dataGraph={outcome.data}
              validationReport={outcome.report}
            />
          )}
        </div>
      </div>
    </section>
  );
}

export const validateRoute: RouteObject = {
  path: VALIDATE_PATH.slice(1),
  element: <ValidatePage />,
};

// In the sidebar's header, next to the search: the way to the validation page.
export function ValidateLink() {
  return (
    <Localized id="validate-open-page" attrs={{ "aria-label": true, title: true }}>
      <NavLink to={VALIDATE_PATH} className="st-manager__icon-button">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
          <path d="M9 12l2 2l4 -4" />
        </svg>
      </NavLink>
    </Localized>
  );
}
