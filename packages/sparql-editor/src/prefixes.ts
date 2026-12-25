import type { Token } from "./tokens.ts";

// Namespaces by their prefix.
export type Prefixes = Record<string, string>;

// The prefixes a query declares itself, and where the last declaration ends.
export function declarations(tokens: Token[]): { prefixes: Prefixes; end: number | undefined } {
  const prefixes: Prefixes = {};
  let end: number | undefined;
  tokens.forEach((token, index) => {
    const [name, iri] = tokens.slice(index + 1);
    if (token.type !== "word") return;
    if (/^base$/i.test(token.text) && name?.type === "iri") end = name.to;
    if (!/^prefix$/i.test(token.text) || name?.type !== "pname" || iri?.type !== "iri") return;
    if (iri.open) return;
    prefixes[name.text.slice(0, -1)] = iri.text.slice(1, -1);
    end = iri.to;
  });
  return { prefixes, end };
}

// The IRI a token stands for.
export function iriOf(token: Token, prefixes: Prefixes): string | undefined {
  if (token.type === "iri") return token.text.slice(1, token.open ? undefined : -1);
  const colon = token.text.indexOf(":");
  const namespace = Object.hasOwn(prefixes, token.text.slice(0, colon))
    ? prefixes[token.text.slice(0, colon)]
    : undefined;
  return namespace === undefined
    ? undefined
    : namespace + token.text.slice(colon + 1).replace(/\\(.)/g, "$1");
}

// A local name that needs no escapes.
const LOCAL_NAME = /^(?:[\p{L}\p{N}_](?:[\p{L}\p{N}_.-]*[\p{L}\p{N}_-])?)?$/u;

export type Shortened = {
  text: string;
  // The prefix it is written with, when the query can't use that yet.
  missing?: [prefix: string, namespace: string];
};

// An IRI as it is written in the query: by the longest namespace the query can use, else by one of
// `known`, whose prefix then has to be declared, else in full.
export function shorten(iri: string, usable: Prefixes, known: Prefixes): Shortened {
  const shortest = (prefixes: Prefixes) =>
    Object.entries(prefixes)
      .filter(
        ([, namespace]) =>
          namespace && iri.startsWith(namespace) && LOCAL_NAME.test(iri.slice(namespace.length)),
      )
      .sort(([, a], [, b]) => b.length - a.length)[0];
  const own = shortest(usable);
  if (own) return { text: `${own[0]}:${iri.slice(own[1].length)}` };
  const missing = shortest(
    // Not a prefix that already means something else.
    Object.fromEntries(Object.entries(known).filter(([prefix]) => !Object.hasOwn(usable, prefix))),
  );
  if (missing) return { text: `${missing[0]}:${iri.slice(missing[1].length)}`, missing };
  return { text: `<${iri}>` };
}
