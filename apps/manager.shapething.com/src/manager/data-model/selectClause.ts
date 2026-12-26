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

// A CONSTRUCT query in parts: up to that word, its template with the braces (none for the short form,
// CONSTRUCT WHERE { … }) and what comes after. Undefined for any other query.
export function splitConstruct(
  query: string,
): { before: string; template: string; after: string; from: boolean } | undefined {
  let start: number | undefined;
  let open = 0;
  let depth = 0;
  for (const { 0: token, index, groups = {} } of query.matchAll(TOKENS)) {
    const word = groups.word?.toUpperCase();
    if (start === undefined) {
      if (word && ["SELECT", "ASK", "DESCRIBE"].includes(word)) return undefined;
      if (word === "CONSTRUCT") start = index;
      continue;
    }
    const parts = (from: number, to: number) => {
      const after = query.slice(to);
      return {
        before: query.slice(0, start),
        template: query.slice(from, to),
        after,
        from: startsWithFrom(after),
      };
    };
    if (depth === 0 && (word === "WHERE" || word === "FROM")) return parts(index, index);
    if (token === "{" && depth++ === 0) open = index;
    else if (token === "}" && --depth === 0) return parts(open, index + 1);
  }
  return undefined;
}

// Whether the first word is FROM, past any comments.
function startsWithFrom(text: string): boolean {
  for (const { 0: token, groups = {} } of text.matchAll(TOKENS)) {
    if (!token.startsWith("#")) return groups.word?.toUpperCase() === "FROM";
  }
  return false;
}

// A SELECT query in parts: its prologue, what it says without the graphs it is over, and those (FROM), as
// written. `named`: it has a FROM NAMED. Undefined for any other query.
export function splitSelect(
  query: string,
): { before: string; select: string; from: string[]; named: boolean } | undefined {
  const from: string[] = [];
  let named = false;
  let start: number | undefined;
  let depth = 0;
  let clause: number | undefined;
  let select = "";
  let done = 0;
  for (const { 0: token, index, groups = {} } of query.matchAll(TOKENS)) {
    const word = groups.word?.toUpperCase();
    if (start === undefined) {
      if (word && ["CONSTRUCT", "ASK", "DESCRIBE"].includes(word)) return undefined;
      if (word === "SELECT") done = start = index;
    } else if (clause !== undefined) {
      if (token.startsWith("#")) continue;
      if (word === "NAMED") {
        named = true;
        continue;
      }
      from.push(token);
      select += query.slice(done, clause);
      done = index + token.length;
      clause = undefined;
    } else if (token === "(") depth++;
    else if (token === ")") depth--;
    else if (depth === 0 && word === "FROM") clause = index;
    else if (depth === 0 && (token === "{" || word === "WHERE")) break;
  }
  if (start === undefined) return undefined;
  return { before: query.slice(0, start), select: select + query.slice(done), from, named };
}

// A query with other names for the prefixes in its text. `rename` is given each, "_" for a blank node, and
// says what goes before the rest of the name, the colon included.
export const renamePrefixes = (query: string, rename: (prefix: string) => string): string =>
  query.replace(TOKENS, (...match) => {
    const token = match[0] as string;
    const { word } = match.at(-1) as { word?: string };
    const colon = word?.indexOf(":") ?? -1;
    return colon < 0 ? token : rename(token.slice(0, colon)) + token.slice(colon + 1);
  });

// The columns of a query's result: what it selects, or for SELECT * the variables of its rows, in the
// order the query first names them.
export function resultVariables(query: string, rows: object[]): string[] {
  const { variables } = selectClause(query);
  if (variables.length > 0) return variables;
  const named = [...query.matchAll(TOKENS)].flatMap(({ groups }) => groups?.variable ?? []);
  const found = new Set(rows.flatMap((row) => Object.keys(row)));
  return [...new Set(named)].filter((variable) => found.has(variable));
}
