// The tokens of a SPARQL 1.2 query that is still being typed. Not the editor's own syntax tree: that
// is of SPARQL 1.1, and says little about a query that doesn't parse yet, which is when it is completed.

export type TokenType =
  | "iri"
  | "pname"
  | "blank"
  | "variable"
  | "string"
  | "number"
  | "word"
  | "language"
  | "comment"
  | "punctuation";

export type Token = {
  type: TokenType;
  text: string;
  from: number;
  to: number;
  // An IRI or a string without its end.
  open?: boolean;
};

const NAME = "[\\p{L}\\p{N}_\\u00B7-]";

const patterns: [TokenType, RegExp][] = [
  ["comment", /#[^\n]*/uy],
  ["string", /"""(?:[^"\\]|\\[^]|"(?!""))*"""|'''(?:[^'\\]|\\[^]|'(?!''))*'''/uy],
  ["string", /"(?!"")(?:[^"\\\n]|\\.)*"|'(?!'')(?:[^'\\\n]|\\.)*'/uy],
  ["iri", /<[^<>"{}|^`\\\s]*>/uy],
  // A blank node before a prefixed name, which _: would be as well.
  ["blank", new RegExp(`_:${NAME}+(?:\\.+${NAME}+)*`, "uy")],
  [
    "pname",
    new RegExp(
      `(?:\\p{L}${NAME}*(?:\\.+${NAME}+)*)?:(?:(?:${NAME}|:|%[0-9A-Fa-f]{2}|\\\\[^\\s\\w])(?:\\.*(?:${NAME}|:|%[0-9A-Fa-f]{2}|\\\\[^\\s\\w]))*)?`,
      "uy",
    ),
  ],
  ["variable", /[?$][\p{L}\p{N}_\u00B7]*/uy],
  ["number", /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/uy],
  ["language", /@[a-zA-Z]*(?:-+[a-zA-Z0-9]+)*/uy],
  ["word", /\p{L}[\p{L}\p{N}_]*/uy],
  ["punctuation", /<<\(|\)>>|<<|>>|\{\||\|\}|\^\^|&&|\|\||!=|<=|>=|[^]/uy],
];

// Strings and IRIs that nothing closes: up to the end of the line, or of the text for a long string.
const openString = /(?:"""|''')[^]*|(?:"(?!"")|'(?!''))[^\n]*/uy;
const openIri = /<[a-zA-Z][^<>"{}|^`\\\s]*/uy;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const space = /\s+/uy;
  let at = 0;
  const match = (pattern: RegExp) => {
    pattern.lastIndex = at;
    return pattern.exec(text)?.[0];
  };
  while (at < text.length) {
    const blank = match(space);
    if (blank) {
      at += blank.length;
      continue;
    }
    let found: Token | undefined;
    for (const [type, pattern] of patterns) {
      if (type === "punctuation") {
        const open = match(openString) ?? match(openIri);
        if (open) {
          const kind = open.startsWith("<") ? "iri" : "string";
          found = { type: kind, text: open, from: at, to: at + open.length, open: true };
          break;
        }
      }
      const matched = match(pattern);
      if (!matched) continue;
      // The modifier of a path, right after what it is of: ex:knows?
      const last = tokens.at(-1);
      const modifies =
        matched === "?" &&
        last?.to === at &&
        (last.type === "iri" || last.type === "pname" || last.text === ")" || last.text === "a");
      found = {
        type: modifies ? "punctuation" : type,
        text: matched,
        from: at,
        to: at + matched.length,
      };
      break;
    }
    tokens.push(found!);
    at = found!.to;
  }
  return tokens;
}
