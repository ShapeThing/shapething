import type { NamedNode, Term } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { xsd } from "@/helpers/namespaces.ts";

const MAILTO = /^mailto:/i;

/** The address as it is read and typed: without mailto:, and without a link's percent-encoding. */
export function addressFromTerm(term: Term): string {
  if (term.termType !== "NamedNode") return term.value.replace(MAILTO, "");
  const address = term.value.replace(MAILTO, "");
  try {
    return decodeURI(address);
  } catch {
    return address;
  }
}

/**
 * A typed address as the kind of term the property holds: a mailto: link where it is an IRI, else a
 * literal. An emptied field is an empty term, not a mailto: without an address.
 */
export function termFromAddress(typed: string, isLink: boolean, datatype?: NamedNode): Term {
  const address = typed.trim().replace(MAILTO, "");
  if (!isLink) return factory.literal(address, datatype ?? xsd("string"));
  return factory.namedNode(address && `mailto:${encodeURI(address)}`);
}
