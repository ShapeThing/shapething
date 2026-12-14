import type { NamedNode } from "@rdfjs/types";

const SPARQL = "http://www.w3.org/ns/sparql#";

// SPARQL built-in function calls, by their local name in the sparql: namespace.
const BUILT_INS = [
  "STR",
  "LANG",
  "LANGMATCHES",
  "DATATYPE",
  "IRI",
  "URI",
  "ABS",
  "CEIL",
  "FLOOR",
  "ROUND",
  "CONCAT",
  "STRLEN",
  "UCASE",
  "LCASE",
  "ENCODE_FOR_URI",
  "CONTAINS",
  "STRSTARTS",
  "STRENDS",
  "STRBEFORE",
  "STRAFTER",
  "SUBSTR",
  "REPLACE",
  "REGEX",
  "YEAR",
  "MONTH",
  "DAY",
  "HOURS",
  "MINUTES",
  "SECONDS",
  "TIMEZONE",
  "TZ",
  "NOW",
  "UUID",
  "STRUUID",
  "MD5",
  "SHA1",
  "SHA256",
  "SHA384",
  "SHA512",
  "COALESCE",
  "IF",
  "STRLANG",
  "STRDT",
  "SAMETERM",
  "ISIRI",
  "ISURI",
  "ISBLANK",
  "ISLITERAL",
  "ISNUMERIC",
  "BOUND",
  "RAND",
];

// Operators, by their local name: the ones the node expressions draft names in its text. Its
// table of SPARQL functions (with minus, multiply, the comparisons) still needs checking.
const OPERATORS: Record<string, string> = {
  plus: "+",
  divide: "/",
  equals: "=",
  "logical-and": "&&",
  "logical-or": "||",
};

const ALLOWS_UNBOUND = new Set(["BOUND", "COALESCE", "IF"]);

export type FunctionCall = {
  render: (args: string[]) => string;
  // bound, coalesce and if are evaluated with unbound arguments; other functions are not applied.
  allowsUnbound: boolean;
};

/**
 * How to call the list parameter function `name` in SPARQL: a sparql: built-in or operator, or
 * any other IRI as an extension function, which the endpoint (or Comunica's extensionFunctions)
 * has to know.
 */
export function sparqlFunctionCall(name: NamedNode): FunctionCall {
  if (!name.value.startsWith(SPARQL)) {
    return { render: (args) => `<${name.value}>(${args.join(", ")})`, allowsUnbound: false };
  }

  const localName = name.value.slice(SPARQL.length);
  // The one unary operator, SPARQL 1.2's logical-not (`!`): sparql:logical-not ( x ), or sparql:logical-not x.
  if (localName === "logical-not") {
    return {
      render: (args) => {
        if (args.length !== 1) throw new Error("sparql:logical-not takes one argument");
        return `(!${args[0]})`;
      },
      allowsUnbound: false,
    };
  }
  const operator = OPERATORS[localName];
  if (operator) {
    return { render: (args) => `(${args.join(` ${operator} `)})`, allowsUnbound: false };
  }

  const builtIn = localName.toUpperCase();
  if (!BUILT_INS.includes(builtIn)) throw new Error(`Unknown SPARQL function sparql:${localName}`);
  return {
    render: (args) => `${builtIn}(${args.join(", ")})`,
    allowsUnbound: ALLOWS_UNBOUND.has(builtIn),
  };
}
