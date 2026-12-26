import { insertNewlineAndIndent } from "@codemirror/commands";
import { getIndentation } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { sparql } from "codemirror-lang-sparql";
import { expect, test } from "vitest";
import { indentation } from "./indent.ts";

const stateOf = (doc: string, anchor = 0) =>
  EditorState.create({ doc, selection: { anchor }, extensions: [sparql(), indentation] });

// The query after Enter at the |, with a | where the cursor is then.
function enter(query: string) {
  let state = stateOf(query.replace("|", ""), query.indexOf("|"));
  insertNewlineAndIndent({ state, dispatch: (transaction) => (state = transaction.state) });
  const { head } = state.selection.main;
  return `${state.sliceDoc(0, head)}|${state.sliceDoc(head)}`;
}

test("a new line follows the one before it", () => {
  expect(enter("SELECT * WHERE {\n  ?s ?p ?o .|\n}")).toBe(
    "SELECT * WHERE {\n  ?s ?p ?o .\n  |\n}",
  );
  expect(enter("SELECT * {\n  ?s a ?t ;\n     ?p ?o ;|\n}")).toBe(
    "SELECT * {\n  ?s a ?t ;\n     ?p ?o ;\n     |\n}",
  );
  expect(enter("SELECT *|")).toBe("SELECT *\n|");
  expect(enter("SELECT * {\n|  ?s ?p ?o }")).toBe("SELECT * {\n\n  |?s ?p ?o }");
});

test("a new line is deeper after an open bracket", () => {
  expect(enter("SELECT * {|")).toBe("SELECT * {\n  |");
  expect(enter("SELECT * {|}")).toBe("SELECT * {\n  |\n}");
  expect(enter("{\n  { ?a ?b ?c } UNION {|")).toBe("{\n  { ?a ?b ?c } UNION {\n    |");
  expect(enter("{\n  } UNION {|")).toBe("{\n  } UNION {\n    |");
  expect(enter('{\n  ?s ?p "{" . # {|')).toBe('{\n  ?s ?p "{" . # {\n  |');
  expect(enter("{\n  OPTIONAL { ?s ?p ?o }|")).toBe("{\n  OPTIONAL { ?s ?p ?o }\n  |");
});

test("a closing bracket goes back to the line of its opening one", () => {
  expect(enter("SELECT * {\n  ?s a ?t ;\n     ?p ?o|}")).toBe(
    "SELECT * {\n  ?s a ?t ;\n     ?p ?o\n|}",
  );
  const query = "SELECT * {\n  OPTIONAL {\n    ?s ?p ?o\n    }";
  expect(getIndentation(stateOf(query), query.lastIndexOf("\n") + 1)).toBe(2);
});
