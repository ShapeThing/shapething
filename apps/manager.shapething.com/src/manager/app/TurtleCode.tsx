import type { ReactNode } from "react";

// Turtle with the same highlighting as the renderer's Storybook (its graph inspector's
// TurtleCode): the same token patterns, the colours in layout.css (.st-turtle-token--*).
const TOKENS = [
  "(?<comment>#[^\\n]*)",
  "(?<string>\"\"\"[\\s\\S]*?\"\"\"|'''[\\s\\S]*?'''|\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')",
  "(?<iri><[^>\\s]*>)",
  "(?<directive>@(?:prefix|base)\\b|\\b(?:PREFIX|BASE)\\b)",
  "(?<prefixedName>[A-Za-z][\\w-]*:[A-Za-z_][\\w.-]*|:[A-Za-z_][\\w.-]*)",
  "(?<keyword>\\btrue\\b|\\bfalse\\b|\\ba\\b)",
  "(?<number>[+-]?\\d+\\.\\d+|[+-]?\\.\\d+|[+-]?\\d+)",
  "(?<punctuation>\\^\\^|[[\\](){};,.])",
].join("|");

export function TurtleCode({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  // A regular expression of its own: a global one keeps its position between uses.
  const pattern = new RegExp(TOKENS, "gi");
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const groups = match.groups ?? {};
    const group = Object.keys(groups).find((name) => groups[name] !== undefined);
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    nodes.push(
      <span key={match.index} className={`st-turtle-token--${group}`}>
        {match[0]}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return <code>{nodes}</code>;
}
