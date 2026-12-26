import { useLocalization } from "@fluent/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { aboutLink } from "../app/paths.ts";

// `code`, or a [link](to) another topic by its id.
const MARKUP = /`([^`]+)`|\[([^\]]+)\]\(([\w-]+)\)/g;

// The topics a text links to.
export const linksIn = (text: string): string[] =>
  [...text.matchAll(MARKUP)].flatMap(([, , , topic]) => topic ?? []);

// A longer text that is one message: paragraphs with an empty line between them, or as a `list` an item
// on each line.
export function Prose({ id, list = false }: { id: string; list?: boolean }) {
  const { l10n } = useLocalization();
  const text = l10n.getString(id);
  if (!list) {
    return text.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{marked(paragraph)}</p>);
  }
  return (
    <ul>
      {text.split("\n").map((item, index) => (
        <li key={index}>{marked(item)}</li>
      ))}
    </ul>
  );
}

function marked(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(MARKUP)) {
    const [whole, code, label, topic] = match;
    nodes.push(
      text.slice(last, match.index),
      code ? (
        <code key={match.index}>{code}</code>
      ) : (
        <Link key={match.index} to={aboutLink(topic)} replace>
          {label}
        </Link>
      ),
    );
    last = match.index + whole.length;
  }
  nodes.push(text.slice(last));
  return nodes;
}
