import {
  pickedCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from "@codemirror/autocomplete";
import type { ChangeSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Literal, NamedNode } from "@rdfjs/types";
import { analyse, type Analysis, type Position } from "./analyse.ts";
import { dictionary } from "./dictionary.ts";
import { shorten, type Prefixes, type Shortened } from "./prefixes.ts";
import type { Suggest, Suggestion, SuggestRequest } from "./suggest.ts";
import { commonTerms } from "./commonTerms.ts";

export type CompletionOptions = {
  // Usable without a declaration in the query.
  prefixes: Prefixes;
  // Declared in the query when a term is picked that needs one.
  knownPrefixes: Prefixes;
  suggest?: Suggest;
};

const XSD = "http://www.w3.org/2001/XMLSchema#";

// A literal as it is written in the query.
function literalText(literal: Literal, usable: Prefixes, known: Prefixes): Shortened {
  const { value, language, datatype } = literal;
  if (datatype.value === `${XSD}integer` && /^[+-]?\d+$/.test(value)) return { text: value };
  if (datatype.value === `${XSD}decimal` && /^[+-]?\d*\.\d+$/.test(value)) return { text: value };
  if (datatype.value === `${XSD}boolean` && /^(true|false)$/.test(value)) return { text: value };
  // The escapes of JSON are SPARQL's as well.
  const quoted = JSON.stringify(value);
  if (language) return { text: `${quoted}@${language}` };
  if (datatype.value === `${XSD}string`) return { text: quoted };
  const type = shorten(datatype.value, usable, known);
  return { ...type, text: `${quoted}^^${type.text}` };
}

const termText = (term: NamedNode | Literal, usable: Prefixes, known: Prefixes): Shortened =>
  term.termType === "Literal"
    ? literalText(term, usable, known)
    : shorten(term.value, usable, known);

// Puts a term in the place of what was typed, with the PREFIX it needs.
function applyTerm({ text, missing }: Shortened, prefixesEnd: number | undefined) {
  return (view: EditorView, completion: Completion, from: number, to: number) => {
    // The quote the editor closed by itself, and the end of an IRI.
    const typed = view.state.sliceDoc(from, from + 1);
    const next = view.state.sliceDoc(to, to + 1);
    const closes = /^["']$/.test(typed) ? typed : typed === "<" ? ">" : undefined;
    const end = next && next === closes ? to + 1 : to;
    const changes: ChangeSpec[] = [{ from, to: end, insert: text }];
    if (missing) {
      const line = `PREFIX ${missing[0]}: <${missing[1]}>`;
      changes.unshift(
        prefixesEnd === undefined
          ? { from: 0, insert: `${line}\n` }
          : { from: prefixesEnd, insert: `\n${line}` },
      );
    }
    const set = view.state.changes(changes);
    view.dispatch({
      changes: set,
      selection: { anchor: set.mapPos(end, 1) },
      annotations: pickedCompletion.of(completion),
      userEvent: "input.complete",
      scrollIntoView: true,
    });
    // After a prefix come its terms.
    if (text.endsWith(":")) startCompletion(view);
  };
}

const request = (
  { position, word, graphs, prefixes }: Analysis,
  options: CompletionOptions,
): Omit<SuggestRequest, "signal"> | undefined => {
  if (!["graph", "subject", "predicate", "value"].includes(position.kind)) return undefined;
  // A variable is not among the terms of the data.
  if (word?.type === "variable") return undefined;
  const about = "about" in position ? position.about : { types: [], properties: [], objectOf: [] };
  const known = { ...options.knownPrefixes, ...options.prefixes, ...prefixes };
  let text = word?.text ?? "";
  let namespace: string | undefined;
  if (word?.type === "pname") {
    const colon = text.indexOf(":");
    namespace = Object.hasOwn(known, text.slice(0, colon))
      ? known[text.slice(0, colon)]
      : undefined;
    // A prefix nobody knows.
    if (namespace === undefined) return undefined;
    text = text.slice(colon + 1);
  } else if (word?.type === "iri") text = text.slice(1);
  else if (word?.type === "string") text = text.replace(/^("""|'''|["'])/, "");
  return {
    position: position.kind as SuggestRequest["position"],
    text,
    about,
    ...(namespace !== undefined && { namespace }),
    ...(word?.type === "string" && { literal: true }),
    ...(position.kind === "value" && position.predicate && { predicate: position.predicate }),
    ...(graphs && position.kind !== "graph" && { graphs }),
  };
};

const count = new Intl.NumberFormat();

function suggestionOption(
  { term, label, description, count: times }: Suggestion,
  analysis: Analysis,
  options: CompletionOptions,
): Completion {
  const usable = { ...options.prefixes, ...analysis.prefixes };
  const written = termText(term, usable, options.knownPrefixes);
  // An IRI in full says less than what it is called.
  const full = term.termType === "NamedNode" && written.text.startsWith("<");
  const named = full && label ? label : undefined;
  const detail = [
    named ? term.value : label !== written.text ? label : undefined,
    times ? `${count.format(times)}×` : undefined,
  ].filter(Boolean);
  const { kind } = analysis.position;
  return {
    label: written.text,
    ...(named && { displayLabel: named }),
    ...(detail.length > 0 && { detail: detail.join(" · ") }),
    ...(description && { info: description }),
    type:
      term.termType === "Literal"
        ? "text"
        : kind === "predicate"
          ? "property"
          : kind === "graph"
            ? "namespace"
            : kind === "value" && isType(analysis.position)
              ? "class"
              : "constant",
    apply: applyTerm(written, analysis.prefixesEnd),
  };
}

const isType = (position: Position) =>
  position.kind === "value" &&
  position.predicate === "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

// Whether to open without anything typed: after a space where the data says what fits, but not on a new
// line, where Enter would pick the first instead of adding another line.
function opens({ explicit, state, pos }: CompletionContext, { kind }: Position): boolean {
  if (explicit) return true;
  return (
    ["graph", "predicate", "value"].includes(kind) && /\S $/.test(state.sliceDoc(pos - 2, pos))
  );
}

const starts = (option: string, typed: string) =>
  option.toLowerCase().startsWith(typed.toLowerCase());

// The words that start a pattern.
const patternWords = "OPTIONAL FILTER BIND VALUES GRAPH UNION MINUS SERVICE SELECT".split(" ");
const expressionWords = ["NOT", "IN", "EXISTS", "AS", "DISTINCT", "SEPARATOR"];

function keywords({ kind }: Position): Completion[] {
  const entries = Object.values(dictionary);
  switch (kind) {
    case "clause":
      return entries;
    case "pattern":
    case "subject":
      return entries.filter(({ label }) => patternWords.includes(label));
    case "expression":
      return entries.filter(
        ({ type, label }) => type === "method" || expressionWords.includes(label),
      );
    case "graph":
      return entries.filter(({ label }) => label === "NAMED");
    case "predicate":
      return [{ type: "keyword", label: "a", detail: "rdf:type" }];
    default:
      return [];
  }
}

function prefixOptions(analysis: Analysis, options: CompletionOptions): Completion[] {
  const usable = { ...options.prefixes, ...analysis.prefixes };
  // The ones it would have to declare only once something is typed: there can be many.
  const offered = analysis.word ? { ...options.knownPrefixes, ...usable } : usable;
  return Object.entries(offered).map(([prefix, namespace]) => ({
    type: "namespace",
    label: `${prefix}:`,
    detail: namespace,
    apply: applyTerm(
      {
        text: `${prefix}:`,
        ...(!Object.hasOwn(usable, prefix) && { missing: [prefix, namespace] }),
      },
      analysis.prefixesEnd,
    ),
  }));
}

// What a completion source gives: in its own order, as `filter: false` keeps it. Asked again for every
// character, as what fits depends on it.
const result = (analysis: Analysis, pos: number, options: Completion[]): CompletionResult | null =>
  options.length > 0
    ? { from: analysis.word?.from ?? pos, options, filter: false, getMatch: matched(analysis) }
    : null;

// Which part of an option is what was typed.
const matched =
  ({ word }: Analysis) =>
  (completion: Completion) => {
    const typed = word?.text.toLowerCase() ?? "";
    const at = (completion.displayLabel ?? completion.label).toLowerCase().indexOf(typed);
    return typed && at >= 0 ? [at, at + typed.length] : [];
  };

// Whether a word is typed as a keyword: those come before the terms of the data then, so that Enter
// doesn't pick one of those.
const asKeyword = (typed: string) => /^(?:\p{Lu}+|a)$/u.test(typed);

// The sources, in the order their options are listed in: variables, the terms of the data, and the rest.
export function completionSources(options: CompletionOptions): CompletionSource[] {
  const read = (context: CompletionContext) => {
    const analysis = analyse(context.state.doc.toString(), context.pos, options.prefixes);
    if (!analysis) return undefined;
    if (!analysis.word && !opens(context, analysis.position)) return undefined;
    return analysis;
  };

  const variables: CompletionSource = (context) => {
    const analysis = read(context);
    if (!analysis) return null;
    const { word, position, variables } = analysis;
    if (position.kind === "other" || (word && !["variable", "word"].includes(word.type)))
      return null;
    // Where the data says what fits, a variable only when one is typed.
    if (!word && (position.kind === "predicate" || position.kind === "graph" || isType(position))) {
      return null;
    }
    const typed = word?.type === "variable" ? word.text.slice(1) : (word?.text ?? "");
    return result(analysis, context.pos, [
      ...(word?.type === "word" && asKeyword(typed)
        ? keywords(position).filter(({ label }) => starts(label, typed))
        : []),
      ...variables
        .filter((variable) => starts(variable.slice(1), typed))
        .map((label) => ({ type: "variable", label })),
    ]);
  };

  const terms: CompletionSource = async (context) => {
    const analysis = options.suggest && read(context);
    const asked = analysis && request(analysis, options);
    if (!asked) return null;
    const abort = new AbortController();
    context.addEventListener("abort", () => abort.abort());
    const suggestions = await options.suggest!({ ...asked, signal: abort.signal }).catch(
      (error: unknown) => {
        // The rest of the completions work without.
        if (!abort.signal.aborted) console.warn("No suggestions for the query:", error);
        return [];
      },
    );
    return result(
      analysis,
      context.pos,
      suggestions.map((suggestion) => suggestionOption(suggestion, analysis, options)),
    );
  };

  const rest: CompletionSource = (context) => {
    const analysis = read(context);
    if (!analysis) return null;
    const { word, position } = analysis;
    if (word?.type === "pname") {
      const [prefix, local] = word.text.split(":", 2) as [string, string];
      const usable = { ...options.knownPrefixes, ...options.prefixes, ...analysis.prefixes };
      // Those of the data come from the host.
      const own = options.suggest && position.kind !== "other" && position.kind !== "expression";
      if (own || !Object.hasOwn(usable, prefix)) return null;
      return result(
        analysis,
        context.pos,
        (commonTerms[usable[prefix]!] ?? [])
          .filter((term) => starts(term, local))
          .map((term) => ({
            type: "constant",
            label: `${prefix}:${term}`,
            apply: applyTerm(
              shorten(
                usable[prefix]! + term,
                { ...options.prefixes, ...analysis.prefixes },
                usable,
              ),
              analysis.prefixesEnd,
            ),
          })),
      );
    }
    if (word && word.type !== "word") return null;
    const typed = word?.text ?? "";
    return result(
      analysis,
      context.pos,
      [
        ...(asKeyword(typed) ? [] : keywords(position)),
        ...(position.kind === "clause" || position.kind === "pattern"
          ? []
          : prefixOptions(analysis, options)),
      ].filter(({ label }) => starts(label, typed)),
    );
  };

  return [variables, terms, rest];
}
