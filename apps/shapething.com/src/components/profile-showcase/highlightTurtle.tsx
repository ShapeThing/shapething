// Highlights one line of the Turtle the RDF panel of ProfileDemo shows, as written by pretty-turtle:
// one line at a time, so each line can carry its own mark of a change.
import type { ReactNode } from "react";

// In order of precedence; the first that matches at a position wins.
const tokens: [kind: string, pattern: RegExp][] = [
  ["comment", /#.*/y],
  ["string", /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/y],
  ["language", /@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*/y],
  ["iri", /<[^>\s]*>/y],
  ["keyword", /@prefix|@base|\ba\b(?=\s)|\^\^/y],
  ["name", /[A-Za-z][\w-]*:[\w\-.%]*[\w%-]|[A-Za-z][\w-]*:|:[\w\-.%]*[\w%-]/y],
  ["number", /[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y],
  ["punctuation", /[;,.[\]()]/y],
];

export function highlightTurtle(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let plain = "";
  let position = 0;
  while (position < line.length) {
    const match = tokens
      .map(([kind, pattern]) => {
        pattern.lastIndex = position;
        const found = pattern.exec(line);
        return found && { kind, text: found[0] };
      })
      .find((found) => found && found.text.length > 0);
    if (!match) {
      plain += line[position++];
      continue;
    }
    if (plain) out.push(plain);
    plain = "";
    if (match.kind === "name") {
      // The prefix and the local name apart, as most highlighters show them.
      const colon = match.text.indexOf(":") + 1;
      out.push(
        <span key={position} className="tt-prefix">
          {match.text.slice(0, colon)}
        </span>,
        <span key={`${position}-local`} className="tt-name">
          {match.text.slice(colon)}
        </span>,
      );
    } else {
      out.push(
        <span key={position} className={`tt-${match.kind}`}>
          {match.text}
        </span>,
      );
    }
    position += match.text.length;
  }
  if (plain) out.push(plain);
  return out;
}
