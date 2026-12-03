import { Localized } from "@fluent/react";
import { rdf, rdfs } from "@shapething/shacl-renderer";
import { Suspense } from "react";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail } from "../app/ListDetail.tsx";
import { useOrigin } from "../app/paths.ts";
import { Tree } from "../app/Tree.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { factory, type Resource } from "../data-model/rdf.ts";
import { countNodes } from "../data-model/tree.ts";
import { owlMeta } from "./metaShapes.ts";
import { useClassPropertyTree } from "./propertyIndex.ts";

export function ClassProperties() {
  const term = useTermParam("class");
  const origin = useOrigin();

  return (
    <ListDetail
      title="tab-properties"
      empty={
        term && (
          <Suspense>
            <EmptyMessage term={term} />
          </Suspense>
        )
      }
      actions={
        // An rdf:Property to start with; the form's type field can make it an OWL property.
        term &&
        origin === "managed" && (
          <CreateButton
            {...owlMeta.property.edit}
            label="new-property"
            kind="property"
            type={rdf("Property")}
            links={(node) => [factory.quad(node, rdfs("domain"), term)]}
            to={(segment) => `./${segment}`}
          />
        )
      }
    >
      {term && (
        <Suspense fallback={<Localized id="class-properties-loading" />}>
          <PropertyTree term={term} />
        </Suspense>
      )}
    </ListDetail>
  );
}

function PropertyTree({ term }: { term: Resource }) {
  const nodes = useClassPropertyTree(term);
  if (nodes.length === 0) return null;
  return <Tree nodes={nodes} linkTo={(segment) => `./${segment}`} />;
}

// Shown in the detail column: an empty tree leaves nothing to select.
function EmptyMessage({ term }: { term: Resource }) {
  const nodes = useClassPropertyTree(term);
  return nodes.length === 0 ? (
    <p>
      <Localized id="class-properties-empty" />
    </p>
  ) : null;
}

export function ClassPropertiesCount() {
  const term = useTermParam("class");
  return term ? <Count term={term} /> : null;
}

function Count({ term }: { term: Resource }) {
  return countNodes(useClassPropertyTree(term));
}
