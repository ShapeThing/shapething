import { useLocalization } from "@fluent/react";
import { sh, Tooltip } from "@shapething/shacl-renderer";
import { Suspense } from "react";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { problems } from "../data-model/problems.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { useCached } from "../data-model/storeCache.ts";
import { useTermLabel } from "./termLabel.ts";

const members = [sh("property"), sh("sparql"), sh("rule")];

// A shield where a node of the data model's own graph has problems (see data-model/problems.ts),
// with what they are as its tooltip. `withMembers`: a shape's row or heading also stands for its
// property shapes, queries and rules.
export function ProblemShield(props: { term: Resource; withMembers?: boolean }) {
  return (
    <Suspense fallback={null}>
      <Shield {...props} />
    </Suspense>
  );
}

function Shield({ term, withMembers }: { term: Resource; withMembers?: boolean }) {
  const dataModel = useDataModel();
  const found = useCached(problems(dataModel));
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();

  const describe = (node: Resource, prefix?: string) =>
    (found.get(termKey(node)) ?? []).map(({ message, term }) => {
      const vars = term && {
        term: term.termType === "NamedNode" ? termLabel(term) : term.value,
      };
      const text = l10n.getString(message, vars || undefined);
      return prefix ? `${prefix}: ${text}` : text;
    });

  const lines = describe(term);
  if (withMembers) {
    for (const member of members) {
      for (const { object } of dataModel.store.getQuads(term, member, null, null)) {
        if (object.termType === "NamedNode" || object.termType === "BlankNode") {
          lines.push(...describe(object, termLabel(object, l10n.getString("complex-path"))));
        }
      }
    }
  }
  if (lines.length === 0) return null;
  const text = lines.join("\n");

  // The renderer's own tooltip, each problem on a line of its own.
  return (
    <Tooltip
      bare
      enabled
      severity="warning"
      placement="right"
      className="st-problem"
      tip={lines.map((line, index) => (
        <div key={index}>{line}</div>
      ))}
    >
      <span role="img" aria-label={text}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
      </span>
    </Tooltip>
  );
}
