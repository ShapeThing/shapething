// What the head of a SELECT query says, read token by token as sparqlIris does: the variables it
// selects in order, none for SELECT *, and whether it names its own dataset (FROM).
const TOKENS = new RegExp(
  [
    // Skipped: a text, long or short, an IRI and a comment.
    String.raw`"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`,
    String.raw`<[^<>"{}|^\x60\\\s]*>|#[^\n]*`,
    String.raw`[?$](?<variable>[\p{L}\d_]+)`,
    // A keyword, or a prefixed name.
    String.raw`(?<word>[\p{L}\d_:.-]+)`,
    String.raw`(?<mark>[(){}])`,
  ].join("|"),
  "gu",
);

export function selectClause(query: string): { variables: string[]; from: boolean } {
  const variables: string[] = [];
  let inSelect = false;
  let depth = 0;
  // The last variable of an expression in brackets is the one it is named: (COUNT(?x) AS ?count).
  let last: string | undefined;
  for (const { groups = {} } of query.matchAll(TOKENS)) {
    const { variable, word, mark } = groups;
    if (!inSelect) {
      inSelect = word?.toUpperCase() === "SELECT";
    } else if (mark === "(") depth++;
    else if (mark === ")") {
      depth--;
      if (depth === 0 && last) variables.push(last);
    } else if (variable) {
      if (depth === 0) variables.push(variable);
      else last = variable;
    } else if (depth === 0 && (mark === "{" || word?.toUpperCase() === "WHERE")) {
      break;
    } else if (depth === 0 && word?.toUpperCase() === "FROM") return { variables, from: true };
  }
  return { variables, from: false };
}

// The columns of a query's result: what it selects, or for SELECT * the variables of its rows, in the
// order the query first names them.
export function resultVariables(query: string, rows: object[]): string[] {
  const { variables } = selectClause(query);
  if (variables.length > 0) return variables;
  const named = [...query.matchAll(TOKENS)].flatMap(({ groups }) => groups?.variable ?? []);
  const found = new Set(rows.flatMap((row) => Object.keys(row)));
  return [...new Set(named)].filter((variable) => found.has(variable));
}
