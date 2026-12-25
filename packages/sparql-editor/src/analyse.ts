import { declarations, iriOf, type Prefixes } from "./prefixes.ts";
import { tokenize, type Token } from "./tokens.ts";

const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

// What the query says about a thing, by the IRIs in it: what its host needs to know which terms fit.
export type Known = {
  // The thing itself, when the query names it.
  iri?: string;
  // Its classes.
  types: string[];
  // The other properties it has.
  properties: string[];
  // The properties it is a value of.
  objectOf: string[];
};

export type Position =
  // The name of a graph: after GRAPH and FROM.
  | { kind: "graph" }
  | { kind: "subject"; about: Known }
  // `about`: the subject it is a property of.
  | { kind: "predicate"; about: Known }
  // `about`: the subject it is a value of. Without a `predicate`, one with a variable or a path that says nothing.
  | { kind: "value"; about: Known; predicate?: string }
  // In a FILTER, BIND and such.
  | { kind: "expression" }
  // After a triple, where another pattern may start.
  | { kind: "pattern" }
  // Outside of the patterns.
  | { kind: "clause" }
  // Where only a certain word fits, such as the datatype of a literal.
  | { kind: "other" };

export type Analysis = {
  position: Position;
  // What is typed of the term at the cursor, undefined between terms.
  word?: Token;
  // The graphs the pattern at the cursor is about, when the query names them.
  graphs?: string[];
  // The variables elsewhere in the query, as they are written.
  variables: string[];
  // The prefixes the query declares, and where the last declaration ends.
  prefixes: Prefixes;
  prefixesEnd: number | undefined;
};

type Term = { type: "iri" | "variable" | "literal" | "blank"; value: string };
type Triple = { subject?: Term; predicate: string; object: Term };

// Where the next term of a triple goes.
type Slot = "subject" | "predicate" | "object" | "end" | "other";

type Frame = {
  type: "group" | "values" | "row" | "expression" | "list" | "path" | "blank" | "reified";
  slot: Slot;
  subject?: Term;
  // The predicate as far as it is typed: its last step, and whether there were others or modifiers.
  step?: { predicate?: string; simple: boolean };
  graph?: string;
  // An expression after FILTER, before its bracket.
  filter?: boolean;
  // An expression in a clause, such as (COUNT(?x) AS ?n), which goes on after it.
  clause?: boolean;
  // The variables of VALUES, and the one whose value is next.
  variables?: string[];
  column?: number;
  // The variable of a comparison, or of an IN and its list.
  compared?: string;
  list?: boolean;
};

// The words after which something else than a triple follows.
const PATTERNS = new Set(["OPTIONAL", "MINUS", "UNION", "EXISTS", "WHERE"]);

class Reader {
  readonly triples: Triple[] = [];
  readonly from: string[] = [];
  private frames: Frame[] = [];
  // At the top, or in a subquery before its pattern.
  private clause = true;
  private describes = false;
  private expectsGraph: "from" | "graph" | undefined;
  private graph: string | undefined;
  private values: string[] | undefined;
  private blanks = 0;
  private last: Token | undefined;

  constructor(private prefixes: Prefixes) {}

  private get frame(): Frame | undefined {
    return this.frames.at(-1);
  }

  private blank(): Term {
    return { type: "blank", value: ` ${this.blanks++}` };
  }

  private push(type: Frame["type"], slot: Slot, more: Partial<Frame> = {}) {
    this.frames.push({ type, slot, graph: this.frame?.graph, ...more });
  }

  private term(token: Token): Term | undefined {
    switch (token.type) {
      case "variable":
        return { type: "variable", value: token.text.slice(1) };
      case "iri":
      case "pname": {
        const value = iriOf(token, this.prefixes);
        return { type: value === undefined ? "blank" : "iri", value: value ?? token.text };
      }
      case "blank":
        return { type: "blank", value: token.text };
      case "string":
      case "number":
        return { type: "literal", value: token.text };
      default:
        return undefined;
    }
  }

  // A whole term, in the slot that is next.
  private fill(frame: Frame, term: Term) {
    switch (frame.slot) {
      case "end":
      // The triple before it was not closed: this starts the next one.
      // falls through
      case "subject":
        frame.subject = term;
        frame.slot = "predicate";
        frame.step = undefined;
        break;
      case "predicate":
        frame.step = {
          predicate: term.type === "iri" ? term.value : undefined,
          simple: !frame.step,
        };
        frame.slot = "object";
        break;
      case "object":
        if (frame.step?.predicate) {
          this.triples.push({
            subject: frame.step.simple ? frame.subject : undefined,
            predicate: frame.step.predicate,
            object: term,
          });
        }
        frame.slot = "end";
        break;
      case "other":
        frame.slot = "end";
    }
  }

  private close(...types: Frame["type"][]) {
    const index = this.frames.findLastIndex(({ type }) => types.includes(type));
    if (index < 0) return;
    this.clause = this.frames[index]!.clause || index === 0;
    this.frames.length = index;
  }

  read(token: Token) {
    this.next(token);
    this.last = token;
  }

  private next(token: Token) {
    if (token.type === "comment") return;
    const { text } = token;
    const frame = this.frame;
    const word = token.type === "word" ? text.toUpperCase() : undefined;

    if (word === "GRAPH") {
      this.expectsGraph = "graph";
      return;
    }
    if (word === "FROM" || word === "USING" || (word === "WITH" && this.clause)) {
      this.expectsGraph = "from";
      return;
    }
    if (this.expectsGraph && word === "NAMED") return;
    if (this.expectsGraph) {
      const term = this.term(token);
      const expected = this.expectsGraph;
      this.expectsGraph = undefined;
      if (term) {
        if (term.type === "iri") {
          if (expected === "graph") this.graph = term.value;
          else this.from.push(term.value);
        }
        return;
      }
    }

    if (text === "{") {
      if (this.values) {
        this.push("values", "other", { variables: this.values, column: 0 });
        this.values = undefined;
      } else {
        const inherited = this.frames.findLast(({ graph }) => graph)?.graph;
        this.push("group", "subject", { graph: this.graph ?? inherited });
        this.graph = undefined;
      }
      this.clause = this.describes = false;
      return;
    }
    if (text === "}") {
      this.close("group", "values");
      if (this.frame?.type === "group") {
        this.frame.slot = "subject";
        this.frame.filter = false;
      }
      return;
    }

    if (word === "VALUES") {
      this.values = [];
      return;
    }
    if (this.values) {
      if (token.type === "variable") this.values.push(text.slice(1));
      return;
    }

    if (this.clause || !frame) {
      if (word === "DESCRIBE") this.describes = true;
      else if (text === "(") {
        this.push("expression", "other", { clause: true });
        this.clause = false;
      }
      return;
    }

    switch (frame.type) {
      case "values":
        if (text === "(") this.push("row", "other", { variables: frame.variables, column: 0 });
        return;
      case "row":
        if (text === ")") this.close("row");
        else if (this.term(token) || word) frame.column!++;
        return;
      case "expression":
        if (text === "(") {
          const list = this.last?.text.toUpperCase() === "IN" && !!frame.compared;
          this.push("expression", "other", list ? { list, compared: frame.compared } : {});
        } else if (text === ")") {
          this.close("expression");
          this.closed();
        } else if (frame.list) return;
        else if (token.type === "variable") frame.compared = text.slice(1);
        else if (!["=", "!="].includes(text) && !/^(in|not)$/i.test(text)) {
          frame.compared = undefined;
        }
        return;
      case "path":
        if (text === "(") this.push("path", "predicate");
        else if (text === ")") {
          this.close("path");
          const outer = this.frame;
          if (outer?.type === "path") return;
          if (outer) {
            outer.step = { simple: false };
            outer.slot = "object";
          }
        }
        return;
    }

    // What is left are triples: in a group, a blank node, a list or a statement about a statement.
    if (frame.filter) {
      if (text === "(") this.push("expression", "other");
      return;
    }
    if (word === "FILTER" || word === "BIND") {
      frame.filter = true;
      return;
    }
    if (word === "SELECT") {
      // A subquery: its clause, up to its pattern.
      this.clause = true;
      return;
    }
    if (word && (PATTERNS.has(word) || word === "SERVICE")) {
      frame.slot = word === "SERVICE" ? "other" : "subject";
      return;
    }
    if (word === "A" && text === "a") {
      if (frame.slot !== "predicate") return;
      this.fill(frame, { type: "iri", value: RDF_TYPE });
      return;
    }
    if (word) {
      if (word === "TRUE" || word === "FALSE") this.fill(frame, { type: "literal", value: text });
      return;
    }
    const term = this.term(token);
    if (term) {
      if (frame.type === "list") return;
      this.fill(frame, term);
      return;
    }
    switch (text) {
      case ".":
        frame.slot = "subject";
        break;
      case ";":
        frame.slot = "predicate";
        frame.step = undefined;
        break;
      case ",":
        frame.slot = "object";
        break;
      case "^^":
      case "~":
        frame.slot = "other";
        break;
      case "/":
      case "|":
        if (frame.slot === "object") frame.slot = "predicate";
        break;
      case "^":
      case "!":
        if (frame.slot === "predicate") frame.step = { simple: false };
        break;
      case "*":
      case "+":
      case "?":
        if (frame.step) frame.step.simple = false;
        break;
      case "(":
        if (frame.slot === "predicate") this.push("path", "predicate");
        else this.push("list", "object");
        break;
      case "[": {
        const subject = this.blank();
        this.fill(frame, subject);
        this.push("blank", "predicate", { subject });
        break;
      }
      case "{|":
        this.push("blank", "predicate", { subject: this.blank() });
        break;
      case "<<":
      case "<<(":
        this.push("reified", "subject");
        break;
      case "]":
      case "|}":
        this.close("blank");
        break;
      case ">>":
      case ")>>":
        this.close("reified");
        if (this.frame) this.fill(this.frame, this.blank());
        break;
      case ")":
        this.close("list");
        if (this.frame) this.fill(this.frame, this.blank());
    }
  }

  // The brackets of a FILTER or BIND are closed: a pattern may follow.
  private closed() {
    if (this.frame?.type !== "group") return;
    this.frame.filter = false;
    this.frame.slot = "subject";
  }

  // The position of the next term, for once the whole query is read, and how to go on after it.
  here(): { position: (triples: Triple[]) => Position; graph?: string } {
    const frame = this.frame && { ...this.frame };
    const graph = this.frames.findLast(({ graph }) => graph)?.graph;
    const position = this.position(frame && { ...frame, step: frame.step && { ...frame.step } });
    // As if the term was there.
    if (this.expectsGraph) this.expectsGraph = undefined;
    else if (this.frame && !["expression", "path", "list"].includes(this.frame.type)) {
      if (this.frame.type === "row") this.frame.column!++;
      this.frame.slot = "end";
    }
    return { position, graph };
  }

  private position(frame: Frame | undefined): (triples: Triple[]) => Position {
    const about = (term: Term | undefined) => (triples: Triple[]) => known(term, triples);
    const variable = (name: string) => (triples: Triple[]) => ofVariable(name, triples);
    if (this.expectsGraph) return () => ({ kind: "graph" });
    if (this.clause || !frame) {
      if (!this.describes) return () => ({ kind: "clause" });
      return () => ({ kind: "subject", about: nothing() });
    }
    switch (frame.type) {
      case "values":
      case "row": {
        const name = frame.variables?.[frame.column! % (frame.variables.length || 1)];
        return name === undefined ? () => ({ kind: "other" }) : variable(name);
      }
      case "expression": {
        const { compared } = frame;
        const compares = (frame.list ? ["(", ","] : ["=", "!="]).includes(this.last?.text ?? "");
        return compared && compares ? variable(compared) : () => ({ kind: "expression" });
      }
      case "path":
        return () => ({ kind: "predicate", about: nothing() });
      case "list":
        return () => ({ kind: "value", about: nothing() });
    }
    if (frame.filter) return () => ({ kind: "expression" });
    const { step, subject } = frame;
    switch (frame.slot) {
      case "subject":
        return () => ({ kind: "subject", about: nothing() });
      case "predicate":
        // The next step of a path: of the values of the last one.
        return step
          ? () => ({
              kind: "predicate",
              about: { ...nothing(), objectOf: step.predicate ? [step.predicate] : [] },
            })
          : (triples) => ({ kind: "predicate", about: about(subject)(triples) });
      case "object":
        return (triples) => ({
          kind: "value",
          about: step?.simple ? about(subject)(triples) : nothing(),
          ...(step?.predicate && { predicate: step.predicate }),
        });
      case "end":
        return () => ({ kind: "pattern" });
      case "other":
        return () => ({ kind: "other" });
    }
  }
}

const nothing = (): Known => ({ types: [], properties: [], objectOf: [] });

const same = (a: Term | undefined, b: Term) =>
  a?.type === b.type && a.value === b.value && a.type !== "literal";

function known(term: Term | undefined, triples: Triple[]): Known {
  if (!term) return nothing();
  const iris = (of: Triple[], part: (triple: Triple) => string) => [...new Set(of.map(part))];
  const said = triples.filter(({ subject }) => same(subject, term));
  return {
    ...(term.type === "iri" && { iri: term.value }),
    types: iris(
      said.filter(({ predicate, object }) => predicate === RDF_TYPE && object.type === "iri"),
      ({ object }) => object.value,
    ),
    properties: iris(
      said.filter(({ predicate }) => predicate !== RDF_TYPE),
      ({ predicate }) => predicate,
    ),
    objectOf: iris(
      triples.filter(({ object }) => same(object, term)),
      ({ predicate }) => predicate,
    ),
  };
}

// What fits where a variable is compared: the values of the property it is of, else the things it can be.
function ofVariable(name: string, triples: Triple[]): Position {
  const variable: Term = { type: "variable", value: name };
  const about = known(variable, triples);
  const of = triples.find(({ object }) => same(object, variable));
  if (!of || about.types.length > 0) return { kind: "subject", about };
  return { kind: "value", about: known(of.subject, triples), predicate: of.predicate };
}

// The word that ends at the cursor, unless it is whole by itself, such as "text" or <iri>.
function wordAt(token: Token | undefined, cursor: number): Token | undefined {
  if (!token || token.to !== cursor) return undefined;
  if (token.type === "string" || token.type === "iri") return token.open ? token : undefined;
  return ["pname", "variable", "word"].includes(token.type) ? token : undefined;
}

// What is being typed at `cursor`; `implied`: prefixes the query can use without declaring them.
// Undefined in a comment.
export function analyse(
  text: string,
  cursor: number,
  implied: Prefixes = {},
): Analysis | undefined {
  // Each side by itself: a string or IRI that is still open ends at the cursor.
  const before = tokenize(text.slice(0, cursor));
  const last = before.at(-1);
  if (last?.type === "comment" && last.to === cursor) return undefined;
  const word = wordAt(last, cursor);
  if (word) before.pop();
  // The rest of the word the cursor is in is not a term of its own.
  const rest = word
    ? text.slice(cursor).replace(/^[^\s<>{}()[\],;"']*["'>]?/, "")
    : text.slice(cursor);
  const after = tokenize(rest);

  const { prefixes } = declarations([...before, ...after]);
  const { end } = declarations(before);
  const reader = new Reader({ ...implied, ...prefixes });
  for (const token of before) reader.read(token);
  const { position, graph } = reader.here();
  for (const token of after) reader.read(token);

  const graphs = graph ? [graph] : reader.from;
  const variables = new Set(
    [...before, ...after]
      .filter(({ type, text }) => type === "variable" && text.length > 1)
      .map(({ text }) => text),
  );
  return {
    position: position(reader.triples),
    ...(word && { word }),
    ...(graphs.length > 0 && { graphs }),
    variables: [...variables],
    prefixes,
    prefixesEnd: end,
  };
}
