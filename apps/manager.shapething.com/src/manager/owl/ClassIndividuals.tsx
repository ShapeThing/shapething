import { Localized } from "@fluent/react";
import type { NamedNode } from "@rdfjs/types";
import { owl, rdf } from "@shapething/shacl-renderer";
import { Suspense } from "react";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { ListDetail, SelectFirst } from "../app/ListDetail.tsx";
import { termToSegment } from "../data-model/segments.ts";
import { useOrigin } from "../app/paths.ts";
import { Tree } from "../app/Tree.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { cached, useCached } from "../data-model/storeCache.ts";
import type { TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "./metaShapes.ts";

// Every named node's direct rdf:type, by class: a class's individuals. Sorted by IRI.
export const individualIndex = ({ store }: Pick<DataModel, "store">) =>
  cached(store, "individualIndex", async () => {
    const byClass = new Map<string, NamedNode[]>();
    for (const { subject, object } of store.getQuads(null, rdf("type"))) {
      if (subject.termType !== "NamedNode") continue;
      const individuals = byClass.get(termKey(object)) ?? [];
      if (!individuals.some((known) => known.equals(subject))) individuals.push(subject);
      byClass.set(termKey(object), individuals);
    }
    for (const individuals of byClass.values()) {
      individuals.sort((a, b) => a.value.localeCompare(b.value));
    }
    return byClass;
  });

function useIndividuals(cls: Resource): TreeNode[] {
  const index = useCached(individualIndex(useDataModel()));
  return (index.get(termKey(cls)) ?? []).map((term) => ({ term, children: [] }));
}

export function ClassIndividuals() {
  const term = useTermParam("class");
  const origin = useOrigin();

  return (
    <ListDetail
      title="tab-individuals"
      empty={
        term && (
          <Suspense>
            <EmptyMessage term={term} />
          </Suspense>
        )
      }
      create={
        // An owl:NamedIndividual of this class; only a named class has individuals made here.
        term?.termType === "NamedNode" &&
        origin === "managed" && (
          <CreateButton
            types={[
              {
                ...owlMeta.individual.edit,
                label: "new-individual",
                kind: "individual",
                type: owl("NamedIndividual"),
                links: (node) => [factory.quad(node, rdf("type"), term)],
                to: (segment) => `./${segment}`,
              },
            ]}
          />
        )
      }
    >
      {term && (
        <Suspense fallback={<Localized id="class-individuals-loading" />}>
          <IndividualList term={term} />
        </Suspense>
      )}
    </ListDetail>
  );
}

function IndividualList({ term }: { term: Resource }) {
  const nodes = useIndividuals(term);
  const dataModel = useDataModel();
  if (nodes.length === 0) return null;
  return (
    <>
      {/* As a shape's properties: the first opens when none is. */}
      <SelectFirst to={termToSegment(nodes[0].term, dataModel)} />
      <Tree nodes={nodes} linkTo={(segment) => `./${segment}`} />
    </>
  );
}

// Shown in the detail column: an empty list leaves nothing to select.
function EmptyMessage({ term }: { term: Resource }) {
  return useIndividuals(term).length === 0 ? (
    <p>
      <Localized id="class-individuals-empty" />
    </p>
  ) : null;
}

export function ClassIndividualsCount() {
  const term = useTermParam("class");
  return term ? <Count term={term} /> : null;
}

function Count({ term }: { term: Resource }) {
  return useIndividuals(term).length;
}
