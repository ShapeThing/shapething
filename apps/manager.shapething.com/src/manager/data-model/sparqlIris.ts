// The IRIs a SPARQL query names, in full or by a prefix: of its own PREFIX lines, or else of the ones
// given. Read token by token rather than parsed, so a query with a mistake in it still counts.
const TOKENS = new RegExp(
  [
    // Skipped: a text, long or short, and a comment.
    String.raw`"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`,
    String.raw`#[^\n]*`,
    String.raw`PREFIX\s+(?<declared>[\p{L}\d_.-]*):\s*<(?<namespace>[^<>\s]*)>`,
    String.raw`<(?<iri>[^<>"{}|^\x60\\\s]+)>`,
    // Not a variable's or a blank node's name.
    String.raw`[?$][\p{L}\d_]+|_:[\p{L}\d_.-]+|@[A-Za-z-]+`,
    String.raw`(?<prefix>[\p{L}][\p{L}\d_.-]*)?:(?<local>(?:[\p{L}\d_:%-]|\\.|\.(?=[\p{L}\d_:%-]))*)`,
  ].join("|"),
  "giu",
);

export function sparqlIris(query: string, prefixes: Record<string, string>): string[] {
  const declared: Record<string, string> = {};
  const iris = new Set<string>();
  for (const { groups = {} } of query.matchAll(TOKENS)) {
    const { namespace, iri, prefix = "", local } = groups;
    if (namespace !== undefined) declared[groups.declared ?? ""] = namespace;
    else if (iri !== undefined) iris.add(iri);
    else if (local !== undefined) {
      const known = [declared, prefixes].find((each) => Object.hasOwn(each, prefix));
      if (known) iris.add(known[prefix]! + local.replace(/\\(.)/g, "$1"));
    }
  }
  return [...iris];
}
