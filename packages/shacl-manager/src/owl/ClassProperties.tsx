import { Localized } from "@fluent/react";
import { rdf, rdfs } from "@shapething/shacl-renderer";
import { Suspense } from "react";
import { Link } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail } from "../app/ListDetail.tsx";
import { placementOf } from "../app/navigation/navigation.ts";
import { classPath, useOrigin } from "../app/paths.ts";
import { useTermLabel } from "../app/termLabel.ts";
import { Tree } from "../app/Tree.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { countNodes } from "../data-model/tree.ts";
import { owlMeta } from "./metaShapes.ts";
import "./classProperties.css";
import { useClassPropertyTree, useInheritedPropertyTrees } from "./propertyIndex.ts";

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

// The class's own properties, then per superclass what it inherits from there, muted below a
// heading that names (and links to) that superclass.
function PropertyTree({ term }: { term: Resource }) {
  const nodes = useClassPropertyTree(term);
  const inherited = useInheritedPropertyTrees(term);
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  return (
    <>
      {nodes.length > 0 && <Tree nodes={nodes} linkTo={(segment) => `./${segment}`} />}
      {inherited.map(({ from, nodes }) => {
        const segment = termToSegment(from, dataModel);
        const origin = placementOf(dataModel, from).origin ?? "imported";
        return (
          <section key={termKey(from)} className="st-inherited-properties">
            <h4 className="st-inherited-properties__heading">
              <Localized
                id="class-properties-inherited"
                vars={{ class: termLabel(from) }}
                elems={{ superclass: <Link to={`${classPath(origin, segment)}/properties`} /> }}
              >
                <span />
              </Localized>
            </h4>
            <Tree nodes={nodes} linkTo={(segment) => `./${segment}`} />
          </section>
        );
      })}
    </>
  );
}

// Shown in the detail column: an empty tree leaves nothing to select.
function EmptyMessage({ term }: { term: Resource }) {
  const nodes = useClassPropertyTree(term);
  const inherited = useInheritedPropertyTrees(term);
  return nodes.length === 0 && inherited.length === 0 ? (
    <p>
      <Localized id="class-properties-empty" />
    </p>
  ) : null;
}

export function ClassPropertiesCount() {
  const term = useTermParam("class");
  return term ? <Count term={term} /> : null;
}

// Its own and its inherited properties together.
function Count({ term }: { term: Resource }) {
  const own = countNodes(useClassPropertyTree(term));
  const inherited = useInheritedPropertyTrees(term);
  return own + inherited.reduce((sum, { nodes }) => sum + countNodes(nodes), 0);
}
