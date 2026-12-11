import type { Term } from "@rdfjs/types";
import { termToSparql } from "@/helpers/sparqlLiteral.ts";
import { toSparql as pathToSparql } from "@/structure/paths/toSparql.ts";
import type { NodeExpression } from "@/nodeExpressions/ast.ts";
import { sparqlFunctionCall } from "@/nodeExpressions/sparqlFunctions.ts";

/** Thrown for an expression with no SPARQL 1.1 translation (yet), such as a shape filter. */
export class NotCompilableError extends Error {}

/**
 * Where an expression is evaluated. `pattern` is SPARQL that binds `focus` (and every var in
 * `vars`), one row per focus node. `vars` identify such a row: the root focus node, plus one
 * var per enclosing shnex:flatMap or shnex:orderBy key. `single` is true when the pattern has
 * exactly one row, which SPARQL needs for a LIMIT/OFFSET that applies per focus node.
 */
type Context = { pattern: string; vars: string[]; focus: string; single: boolean };

/**
 * A compiled expression: `pattern` contains its context's pattern, so it stands on its own, and
 * binds `out` once per output node. `order` is the ORDER BY of an shnex:orderBy, kept only as far
 * as the limit/offset around it: SPARQL has no order inside a result, only on the final one.
 */
type Compiled = { pattern: string; out: string; order?: { clause: string; vars: string[] } };

/**
 * Compiles `expression` to a SPARQL 1.1 SELECT that evaluates it for each of `focusNodes`
 * (IRIs or literals: blank nodes have no query-text form). The rows are ?focusNode and ?value.
 */
export function compileNodeExpression(expression: NodeExpression, focusNodes: Term[]): string {
  const values = focusNodes.map((term) => {
    const sparql = termToSparql(term);
    if (!sparql) throw new NotCompilableError(`Focus node ${term.value} is a blank node`);
    return sparql;
  });

  const compiler = new Compiler();
  const root: Context = {
    pattern: `VALUES ?focusNode { ${values.join(" ")} }`,
    vars: ["?focusNode"],
    focus: "?focusNode",
    single: focusNodes.length === 1,
  };
  const compiled = compiler.compile(expression, root);
  const orderBy = compiled.order ? `\nORDER BY ?focusNode ${compiled.order.clause}` : "";
  return `SELECT ?focusNode (${compiled.out} AS ?value) WHERE {\n${compiled.pattern}\nFILTER(BOUND(${compiled.out}))\n}${orderBy}`;
}

class Compiler {
  #count = 0;

  fresh(): string {
    return `?v${++this.#count}`;
  }

  compile(expression: NodeExpression, context: Context): Compiled {
    const out = this.fresh();
    const vars = context.vars.join(" ");

    switch (expression.type) {
      case "constant":
        return {
          pattern: `${context.pattern}\nVALUES ${out} { ${constant(expression.term)} }`,
          out,
        };

      case "list":
        return {
          pattern: `${context.pattern}\nVALUES ${out} { ${expression.terms.map(constant).join(" ")} }`,
          out,
        };

      case "empty":
        return { pattern: `${context.pattern}\nFILTER(false)`, out };

      case "var":
        if (expression.name !== "focusNode") {
          throw new NotCompilableError(`shnex:var "${expression.name}" is not in scope`);
        }
        return { pattern: `${context.pattern}\nBIND(${context.focus} AS ${out})`, out };

      case "pathValues": {
        const start = expression.focusNode
          ? this.compile(expression.focusNode, context)
          : { pattern: context.pattern, out: context.focus };
        // Path values hold each node once, which a sequence path in SPARQL does not.
        return {
          pattern: `{ SELECT DISTINCT ${vars} ${out} WHERE {\n${start.pattern}\n${start.out} ${pathToSparql(expression.path)} ${out} .\n} }`,
          out,
        };
      }

      case "distinct": {
        const nodes = this.compile(expression.nodes, context);
        return {
          pattern: `{ SELECT DISTINCT ${vars} (${nodes.out} AS ${out}) WHERE {\n${nodes.pattern}\n} }`,
          out,
        };
      }

      // An empty input still gives one row per focus node: the OPTIONAL keeps the context row.
      case "count":
      case "sum":
      case "exists": {
        const nodes = this.compile(expression.nodes, context);
        const aggregate =
          expression.type === "count"
            ? `COUNT(${nodes.out})`
            : expression.type === "sum"
              ? `SUM(${nodes.out})`
              : `(COUNT(${nodes.out}) > 0)`;
        return {
          pattern: `{ SELECT ${vars} (${aggregate} AS ${out}) WHERE {\n${context.pattern}\nOPTIONAL {\n${nodes.pattern}\n}\n} GROUP BY ${vars} }`,
          out,
        };
      }

      // An empty input gives no output, so no OPTIONAL.
      case "min":
      case "max": {
        const nodes = this.compile(expression.nodes, context);
        const aggregate = expression.type === "min" ? "MIN" : "MAX";
        return {
          pattern: `{ SELECT ${vars} (${aggregate}(${nodes.out}) AS ${out}) WHERE {\n${nodes.pattern}\n} GROUP BY ${vars} }`,
          out,
        };
      }

      case "if": {
        const condition = this.compile(expression.condition, context);
        // Only the list ( true ) selects shnex:then.
        const truthy = `{ SELECT ${vars} WHERE {\n${condition.pattern}\n} GROUP BY ${vars} HAVING (COUNT(${condition.out}) = 1 && sameTerm(SAMPLE(${condition.out}), true)) }`;
        const branches: string[] = [];
        if (expression.thenExpression) {
          const then = this.compile(expression.thenExpression, context);
          branches.push(`{\n${truthy}\n${then.pattern}\nBIND(${then.out} AS ${out})\n}`);
        }
        if (expression.elseExpression) {
          const otherwise = this.compile(expression.elseExpression, context);
          branches.push(
            `{\n${otherwise.pattern}\nMINUS ${truthy}\nBIND(${otherwise.out} AS ${out})\n}`,
          );
        }
        return { pattern: `{\n${branches.join("\nUNION\n")}\n}`, out };
      }

      case "concat": {
        if (expression.items.length === 0) return this.compile({ type: "empty" }, context);
        const branches = expression.items.map((item) => {
          const compiled = this.compile(item, context);
          return `{\n${compiled.pattern}\nBIND(${compiled.out} AS ${out})\n}`;
        });
        return { pattern: `{\n${branches.join("\nUNION\n")}\n}`, out };
      }

      case "intersection": {
        if (expression.items.length === 0) return this.compile({ type: "empty" }, context);
        const [first, ...rest] = expression.items.map((item) => this.compile(item, context));
        const joins = rest
          .map((item) => `{\n${item.pattern}\n}\nFILTER(sameTerm(${first.out}, ${item.out}))`)
          .join("\n");
        return {
          pattern: `{ SELECT DISTINCT ${vars} (${first.out} AS ${out}) WHERE {\n{\n${first.pattern}\n}\n${joins}\n} }`,
          out,
        };
      }

      case "remove": {
        const nodes = this.compile(expression.nodes, context);
        const remove = this.compile(expression.remove, context);
        // MINUS compares by term equality, as the spec does.
        return {
          pattern: `{\n${nodes.pattern}\nMINUS {\n${remove.pattern}\nBIND(${remove.out} AS ${nodes.out})\n}\n}`,
          out: nodes.out,
        };
      }

      case "limit":
      case "offset": {
        if (!context.single) {
          throw new NotCompilableError(
            `shnex:${expression.type} per focus node needs one focus node at a time`,
          );
        }
        const nodes = this.compile(expression.nodes, context);
        const orderVars = nodes.order?.vars.join(" ") ?? "";
        const orderBy = nodes.order ? `ORDER BY ${nodes.order.clause}` : "";
        const slice =
          expression.type === "limit" ? `LIMIT ${expression.limit}` : `OFFSET ${expression.offset}`;
        return {
          pattern: `{ SELECT ${vars} ${nodes.out} ${orderVars} WHERE {\n${nodes.pattern}\n} ${orderBy} ${slice} }`,
          out: nodes.out,
          ...(nodes.order ? { order: nodes.order } : {}),
        };
      }

      case "orderBy": {
        const nodes = this.compile(expression.nodes, context);
        const keyContext: Context = {
          pattern: nodes.pattern,
          vars: [...context.vars, nodes.out],
          focus: nodes.out,
          single: false,
        };
        const key = this.compile(expression.key, keyContext);
        const keyVar = this.fresh();
        // The key is the first output of the key expression; MIN stands in for "first".
        return {
          pattern: `{ SELECT ${vars} ${nodes.out} (MIN(${key.out}) AS ${keyVar}) WHERE {\n${nodes.pattern}\nOPTIONAL {\n${key.pattern}\n}\n} GROUP BY ${vars} ${nodes.out} }`,
          out: nodes.out,
          order: {
            clause: `${expression.descending ? "DESC" : "ASC"}(${keyVar})`,
            vars: [keyVar],
          },
        };
      }

      case "flatMap": {
        if (!expression.nodes) return this.compile(expression.expression, context);
        const nodes = this.compile(expression.nodes, context);
        return this.compile(expression.expression, {
          pattern: nodes.pattern,
          vars: [...context.vars, nodes.out],
          focus: nodes.out,
          single: false,
        });
      }

      case "instancesOf": {
        const classes = this.compile(expression.classes, context);
        return {
          pattern: `{ SELECT DISTINCT ${vars} ${out} WHERE {\n${classes.pattern}\nFILTER(isIRI(${classes.out}))\n${out} <http://www.w3.org/1999/02/22-rdf-syntax-ns#type>/<http://www.w3.org/2000/01/rdf-schema#subClassOf>* ${classes.out} .\n} }`,
          out,
        };
      }

      case "function": {
        const call = sparqlFunctionCall(expression.function);
        const args = expression.args.map((arg) => this.compile(arg, context));
        // bound, coalesce and if take unbound arguments; every other function needs them all.
        const joins = args
          .map((arg) =>
            call.allowsUnbound ? `OPTIONAL {\n${arg.pattern}\n}` : `{\n${arg.pattern}\n}`,
          )
          .join("\n");
        return {
          pattern: `${context.pattern}\n${joins}\nBIND(${call.render(args.map((arg) => arg.out))} AS ${out})`,
          out,
        };
      }

      case "filterShape":
      case "findFirst":
      case "matchAll":
      case "nodesMatching":
      case "conformsToShape":
        throw new NotCompilableError(`shnex:${expression.type} needs SHACL validation`);
    }
  }
}

function constant(term: Term): string {
  const sparql = termToSparql(term);
  if (!sparql) throw new NotCompilableError(`No SPARQL form for the constant ${term.value}`);
  return sparql;
}
