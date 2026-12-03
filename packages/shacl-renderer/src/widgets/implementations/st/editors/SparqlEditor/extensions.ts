import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { Diagnostic } from "@codemirror/lint";
import { hoverTooltip, type EditorView } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { Parser } from "sparqljs";
import { prefixDeclarationLines, type PrefixDeclaration } from "@/helpers/sparqlPrefixes.ts";
import { dictionary } from "./dictionary.ts";

// Ported from app.shapething.com's SparqlEditor (core/components/SparqlEditor/extentions). The
// prefixes are the ones the node holding the query declares through sh:prefixes/sh:declare (see
// helpers/sparqlPrefixes.ts), rather than a prop.

/** SPARQL keywords, anywhere but right after a prefix's colon. */
export function keywordCompletionSource(context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/\w*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  const beforeCursor = context.state.doc.sliceString(Math.max(0, context.pos - 20), context.pos);
  if (/\w+:\s*\w*$/.test(beforeCursor)) return null;

  return { from: word.from, options: Object.values(dictionary), validFor: /^\w*$/ };
}

// Common terms of well-known vocabularies, offered after their prefix's colon.
const commonTerms: Record<string, string[]> = {
  rdf: ["type", "Property", "Statement", "subject", "predicate", "object", "first", "rest", "nil"],
  rdfs: ["label", "comment", "Class", "subClassOf", "subPropertyOf", "domain", "range", "Resource"],
  owl: [
    "Class",
    "ObjectProperty",
    "DatatypeProperty",
    "Thing",
    "sameAs",
    "equivalentClass",
    "equivalentProperty",
  ],
  xsd: ["string", "integer", "decimal", "boolean", "date", "dateTime", "time", "float", "double"],
  sh: [
    "NodeShape",
    "PropertyShape",
    "targetClass",
    "targetNode",
    "property",
    "path",
    "datatype",
    "minCount",
    "maxCount",
  ],
  skos: ["Concept", "ConceptScheme", "prefLabel", "altLabel", "hiddenLabel", "broader", "narrower"],
  foaf: ["Person", "name", "mbox", "homepage", "knows", "Agent"],
  dct: ["title", "description", "creator", "created", "modified", "subject"],
  schema: ["Person", "Organization", "Thing", "name", "description", "url"],
};

/** prefix:term completions, for a known prefix. */
export function prefixedTermCompletionSource(prefixes: PrefixDeclaration[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const beforeCursor = context.state.doc.sliceString(Math.max(0, context.pos - 20), context.pos);
    const match = beforeCursor.match(/(\w+):(\w*)$/);
    if (!match) return null;
    const [, prefix, partialTerm] = match;
    if (!prefixes.some((declaration) => declaration.prefix === prefix)) return null;

    const options: Completion[] = (commonTerms[prefix] ?? []).map((term) => ({
      type: "property",
      label: term,
      boost: 90,
    }));
    return { from: context.pos - partialTerm.length, options, validFor: /^\w*$/ };
  };
}

/** The declared prefixes, and the variables of the enclosing SELECT clause. */
export function localCompletionSource(prefixes: PrefixDeclaration[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const beforeCursor = context.state.doc.sliceString(Math.max(0, context.pos - 50), context.pos);
    if (/(\w+):\w*$/.test(beforeCursor)) return null;

    const options: Completion[] = prefixes.map(({ prefix, namespace }) => ({
      type: "constant",
      label: `${prefix}:`,
      detail: namespace,
      boost: 100,
    }));

    const read = (node: SyntaxNode) => context.state.doc.sliceString(node.from, node.to);
    const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
    for (let node: SyntaxNode | null = inner; node; node = node.parent) {
      if (node.name !== "SelectQuery") continue;
      const vars = node.getChild("SelectClause")?.getChildren("Var") ?? [];
      options.push(...vars.map((v) => ({ type: "variable", label: read(v), boost: 99 })));
      break;
    }

    const word = context.matchBefore(/\w*/);
    return { from: word?.from ?? context.pos, options, validFor: /^\w*$/ };
  };
}

const parser = new Parser();

/**
 * A parse error, as a diagnostic. The query is parsed as it runs: with a PREFIX line in front for
 * every declared prefix it doesn't declare itself - so a prefix sh:prefixes declares isn't
 * reported as unknown. Those lines are counted off the error's position again.
 */
export function sparqlLinter(prefixes: PrefixDeclaration[]) {
  return (view: EditorView): Diagnostic[] => {
    const doc = view.state.doc;
    const query = doc.toString();
    if (!query.trim()) return [];
    const prefixLines = prefixDeclarationLines(query, prefixes);
    try {
      parser.parse([...prefixLines, query].join("\n"));
      return [];
    } catch (error) {
      const loc = (error as { hash?: { loc?: Record<string, number> } }).hash?.loc;
      const position = (line: number, column: number) => {
        const docLine = line - prefixLines.length;
        if (docLine < 1 || docLine > doc.lines) return undefined;
        return Math.min(doc.line(docLine).from + column, doc.line(docLine).to);
      };
      const from = loc ? position(loc.first_line, loc.first_column) : undefined;
      const to = loc ? position(loc.last_line, loc.last_column) : undefined;
      return [
        {
          from: from ?? 0,
          to: Math.max(to ?? doc.length, from ?? 0),
          message: (error as Error).message,
          severity: "error",
        },
      ];
    }
  };
}

/** A keyword's description, example and documentation link, on hover. */
export const keywordHover = hoverTooltip((view, pos, side) => {
  const name = syntaxTree(view.state).cursorAt(pos).type.name;
  if (!(name in dictionary)) return null;
  const entry = dictionary[name as keyof typeof dictionary];

  const { from, to, text } = view.state.doc.lineAt(pos);
  let start = pos;
  let end = pos;
  while (start > from && /\w/.test(text[start - from - 1])) start--;
  while (end < to && /\w/.test(text[end - from])) end++;
  if ((start === pos && side < 0) || (end === pos && side > 0)) return null;

  return {
    pos: start,
    end,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "st-sparql-editor__hover";
      const type = dom.appendChild(document.createElement("span"));
      type.className = "st-sparql-editor__hover-type";
      type.textContent = entry.type;
      dom.appendChild(document.createElement("p")).textContent = entry.description;
      dom.appendChild(document.createElement("pre")).textContent = entry.example;
      const link = dom.appendChild(document.createElement("a"));
      link.href = entry.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `${name} documentation`;
      return { dom };
    },
  };
});
