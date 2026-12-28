import { RdfStore } from "rdf-stores";
import type { Environment, RawEnvironment } from "@/environment.ts";

const MODES = ["edit", "view", "facet", "report", "table", "triples", "calendar", "list"] as const;
const LANGUAGE_MODES = ["switcher", "individual"] as const;
const BCP47_PATTERN = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|\d{3}))?$/;

const hasTermType = (value: unknown, ...termTypes: string[]): boolean =>
  typeof value === "object" &&
  value !== null &&
  termTypes.includes((value as { termType?: unknown }).termType as string);

const isNamedNode = (value: unknown): boolean => hasTermType(value, "NamedNode");

// The last, non-removable step of runPreprocessors: whatever a custom chain did, this is the
// actual guard that the result is usable, and the only place a RawEnvironment is asserted into
// a real Environment.
export const assertValidEnvironment = (environment: RawEnvironment): Environment => {
  const errors: string[] = [];

  for (const key of ["shapesGraph", "dataGraph", "scoresGraph"] as const) {
    const value = environment[key];
    if (!(value instanceof RdfStore)) {
      const description = value instanceof URL ? value.href : typeof value;
      errors.push(`${key} must resolve to an RdfStore, got ${description}`);
    }
  }

  // Facet mode has no single focus node at all (it walks the whole shapesGraph instead - see
  // resolution/targets.ts's facetableRootShapes) - focusNode/nodeShapes stay at their harmless
  // defaultEnvironment placeholders and are simply never read, so neither is required here. For
  // every other mode both remain mandatory, same as before.
  // Report mode renders whichever focus nodes the report mentions, so it has no single focus node
  // either - it needs the report itself instead.
  if (environment.mode === "report") {
    if (!(environment.validationReport instanceof RdfStore)) {
      errors.push("validationReport must resolve to an RdfStore in report mode");
    }
    // Triples mode shows the data graph as it is: no focus node, and no shapes needed.
  } else if (environment.mode !== "facet" && environment.mode !== "triples") {
    // Table, calendar and list mode show the targets of nodeShapes, so they need those but no
    // focus node.
    if (
      environment.mode !== "table" &&
      environment.mode !== "calendar" &&
      environment.mode !== "list" &&
      !hasTermType(environment.focusNode, "NamedNode", "BlankNode")
    ) {
      errors.push(
        `focusNode must be a NamedNode or BlankNode, got ${JSON.stringify(environment.focusNode)}`,
      );
    }

    if (
      !Array.isArray(environment.nodeShapes) ||
      !environment.nodeShapes.every(isNamedNode) ||
      environment.nodeShapes.length === 0
    ) {
      errors.push(
        `nodeShapes must be an array of NamedNodes, got ${JSON.stringify(environment.nodeShapes)}`,
      );
    }
  }

  if (!MODES.includes(environment.mode)) {
    errors.push(`mode must be one of ${MODES.join(", ")}, got ${JSON.stringify(environment.mode)}`);
  }

  for (const key of ["interfaceLanguage", "contentLanguage"] as const) {
    if (typeof environment[key] !== "string" || !BCP47_PATTERN.test(environment[key])) {
      errors.push(`${key} must be a BCP47 language tag, got ${JSON.stringify(environment[key])}`);
    }
  }

  for (const key of ["contentLanguages", "interfaceLanguages"] as const) {
    const value = environment[key];
    if (
      !Array.isArray(value) ||
      !value.every((language) => typeof language === "string" && BCP47_PATTERN.test(language))
    ) {
      errors.push(`${key} must be an array of BCP47 language tags, got ${JSON.stringify(value)}`);
    }
  }

  if (!LANGUAGE_MODES.includes(environment.languageMode)) {
    errors.push(
      `languageMode must be one of ${LANGUAGE_MODES.join(", ")}, got ${JSON.stringify(
        environment.languageMode,
      )}`,
    );
  }

  if (errors.length > 0) {
    throw new Error(`Invalid Environment:\n${errors.map((error) => `  - ${error}`).join("\n")}`);
  }

  // Checked above: the graph fields are RdfStore instances, so this RawEnvironment is a valid Environment.
  return environment as Environment;
};
