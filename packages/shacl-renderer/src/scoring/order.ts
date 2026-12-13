import type { Term } from "@rdfjs/types";

// The ordering primitives the score function (SHACL UI 4.5, step 2) needs, written so every
// implementation gets the same order: strings by Unicode code point, scores as exact decimals.

/**
 * Compares two strings by their Unicode code point values - what the spec orders shui:widget IRIs
 * by. JavaScript's own `<` compares UTF-16 code units instead, which differs as soon as a string
 * holds a character above U+FFFF: its surrogate pair (U+D800-U+DFFF) sorts before U+E000-U+FFFF
 * by code unit, but after it by code point.
 */
export function compareCodePoints(a: string, b: string): number {
  if (a === b) return 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i)!;
    const cb = b.codePointAt(j)!;
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 0xffff ? 2 : 1;
    j += cb > 0xffff ? 2 : 1;
  }
  // One is a prefix of the other: the shorter sorts first.
  if (i < a.length) return 1;
  if (j < b.length) return -1;
  return 0;
}

/** An xsd:integer or xsd:decimal value, exactly: `digits` scaled down by 10^`scale`. */
export type ExactDecimal = { digits: bigint; scale: number };

const DECIMAL_LEXICAL = /^([+-]?)(\d*)(?:\.(\d*))?$/;

/**
 * Parses an xsd:integer/xsd:decimal lexical form ("20", "+20.50", "-.5") without going through a
 * float, so "20.0" and "20" compare equal and two scores that differ only far behind the decimal
 * point still compare as different - parseFloat would round both cases differently than another
 * implementation might. Returns undefined for anything that isn't such a lexical form.
 */
export function parseExactDecimal(lexical: string): ExactDecimal | undefined {
  const match = DECIMAL_LEXICAL.exec(lexical.trim());
  if (!match) return undefined;
  const [, sign, whole = "", fraction = ""] = match;
  if (!whole && !fraction) return undefined;
  const digits = BigInt(`${sign === "-" ? "-" : ""}${whole || "0"}${fraction}`);
  return { digits, scale: fraction.length };
}

/** Numeric comparison of two exact decimals: negative when a < b. */
export function compareExactDecimal(a: ExactDecimal, b: ExactDecimal): number {
  const scale = Math.max(a.scale, b.scale);
  const left = a.digits * 10n ** BigInt(scale - a.scale);
  const right = b.digits * 10n ** BigInt(scale - b.scale);
  return left === right ? 0 : left < right ? -1 : 1;
}

/**
 * Orders the nodes of two widget matchers, the last tie-break when two shui:WidgetScore instances
 * share both their score and their widget: IRIs by code point, and any blank node after every IRI
 * (a blank node has no label that is stable across parses, so two of them keep the order they
 * were found in).
 */
export function compareMatcherNodes(a: Term, b: Term): number {
  const aIri = a.termType === "NamedNode";
  const bIri = b.termType === "NamedNode";
  if (aIri && bIri) return compareCodePoints(a.value, b.value);
  if (aIri !== bIri) return aIri ? -1 : 1;
  return 0;
}
