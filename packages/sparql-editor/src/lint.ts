import type { Diagnostic } from "@codemirror/lint";
import { Parser } from "@traqula/parser-sparql-1-2";
import type { Prefixes } from "./prefixes.ts";

// What the parser says of a token it did not expect.
type SyntaxProblem = {
  token: { image: string; startOffset: number; endOffset?: number };
  previousToken?: { startOffset: number; endOffset?: number };
};

class SyntaxProblems extends Error {
  constructor(readonly first: SyntaxProblem) {
    super("The query can't be parsed.");
  }
}

// Making a parser takes long: once, when the first query is checked.
let parser: Parser | undefined;

// Handed to the parser as it is made, but not in its types.
const options = {
  errorHandler: ([first]: SyntaxProblem[]) => {
    throw new SyntaxProblems(first!);
  },
};

// The first problem that keeps a query from running, if it has one. `prefixes`: those it can use
// without declaring them.
export function lintQuery(query: string, prefixes: Prefixes): Diagnostic[] {
  if (!query.trim()) return [];
  parser ??= new Parser(options as object);
  try {
    parser.parse(query, { prefixes: { ...prefixes } });
    return [];
  } catch (error) {
    return [{ severity: "error", ...problem(error, query) }];
  }
}

function problem(error: unknown, query: string): Pick<Diagnostic, "from" | "to" | "message"> {
  const whole = { from: 0, to: query.length };
  if (error instanceof SyntaxProblems) {
    const { token, previousToken } = error.first;
    // At the end there is no token.
    if (!token.image) {
      const from = previousToken?.startOffset ?? 0;
      const to = (previousToken?.endOffset ?? query.length - 1) + 1;
      return { from, to, message: "The query is not finished after this." };
    }
    return {
      from: token.startOffset,
      to: (token.endOffset ?? token.startOffset) + 1,
      message: `Unexpected ${token.image}`,
    };
  }
  const { message } = error as Error;
  const offset = /at offset: (\d+)/.exec(message)?.[1];
  if (offset) {
    const from = Number(offset);
    const character = query.charAt(from);
    return /["']/.test(character)
      ? { from, to: query.length, message: "This text has no closing quote." }
      : { from, to: from + 1, message: `Unexpected ${character}` };
  }
  const prefix = /^Unknown prefix: (.*)$/.exec(message)?.[1];
  const variable = /^Variable (\S+) used/.exec(message)?.[1];
  const named = prefix !== undefined ? `${prefix}:` : variable && `?${variable}`;
  const from = named ? query.search(new RegExp(`(?<![\\w<])${escape(named)}`)) : -1;
  return {
    ...(from >= 0 ? { from, to: from + named!.length } : whole),
    message: prefix !== undefined ? `The prefix ${prefix}: is not declared.` : message,
  };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
