import { Localized, useLocalization } from "@fluent/react";
import { rdf, rdfs } from "@shapething/shacl-renderer";
import { Suspense, use, useDeferredValue, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { CreateButton } from "../app/edit/CreateButton.tsx";
import { useVisit } from "../app/KeepAliveOutlet.tsx";
import { ListDetail, SelectFirst } from "../app/ListDetail.tsx";
import { Tooltip } from "@shapething/shacl-renderer";
import { PropertyCount } from "../app/PropertyCount.tsx";
import { filterTree, placementOf, type Placement } from "../app/navigation/navigation.ts";
import { classPath, subjectPath, useOrigin } from "../app/paths.ts";
import { termTitle, useTermLabel } from "../app/termLabel.ts";
import {
  ExpansionButtons,
  ExpansionContext,
  revealPath,
  Tree,
  useExpansion,
} from "../app/Tree.tsx";
import { useTermParam } from "../app/useTermParam.ts";
import { PropertyFilterChips, usePropertyFilter } from "../app/Sidebar.tsx";
import { FilterSettingsButton } from "../app/FilterSettings.tsx";
import {
  FiltersScope,
  useFilters,
  useFilterState,
  type FilterRow,
} from "../app/sidebarFilters.tsx";
import { matchesStatus } from "../data-model/deprecated.ts";
import { useCommit, useDataModel } from "../data-model/dataModelContext.ts";
import type { DataModel } from "../data-model/loadDataModel.ts";
import {
  addPropertyToProfile,
  constrainingShapes,
  profileShape,
  shapeOrigin,
} from "../data-model/fromOntology.ts";
import { useVocabularies } from "../data-model/vocabularies.ts";
import { factory, termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { countNodes, type TreeNode } from "../data-model/tree.ts";
import { owlMeta } from "./metaShapes.ts";
import "./classProperties.css";
import { useClassPropertyTree, useInheritedPropertyTrees } from "./propertyIndex.ts";

// The sidebar's filter rows, but Show: every row here is a property.
const propertyFilterRows: FilterRow[] = ["from", "profile", "imports", "prefixes", "status"];

export function ClassProperties() {
  const term = useTermParam("class");
  const origin = useOrigin();
  const vocabularies = useVocabularies();
  // Its own filters, apart from the sidebar's: for the chips, the tree and their settings.
  const filters = useFilterState("properties");
  const { settings } = filters;
  const anyChips =
    settings.from ||
    settings.imports ||
    settings.prefixes ||
    settings.status ||
    (vocabularies.shacl && settings.profile);
  const [text, setText] = useState("");
  // A search field the settings hide doesn't filter either.
  const query = useDeferredValue(text.trim().toLowerCase());
  // Everything starts closed: a class's own properties show, their sub-properties folded.
  const { expansion, expand } = useExpansion(query, {
    collapseOnClear: true,
    initiallyOpen: false,
  });
  // And again each time the page comes back, which KeepAliveOutlet kept as it was left.
  const visit = useVisit();
  const [seenVisit, setSeenVisit] = useState(visit);
  if (visit !== seenVisit) {
    setSeenVisit(visit);
    setText("");
    expand(false);
  }

  return (
    <ListDetail
      title="tab-properties"
      count={term && <OwnCount term={term} />}
      filter={{
        value: text,
        onChange: setText,
        placeholder: "properties-filter",
        chips: term && anyChips && (
          <FiltersScope value={filters}>
            <Suspense fallback={null}>
              <ClassPropertyChips term={term} />
            </Suspense>
          </FiltersScope>
        ),
      }}
      empty={
        term && (
          <Suspense>
            <EmptyMessage term={term} />
          </Suspense>
        )
      }
      actions={
        term && (
          <div className="st-list-detail__actions">
            {/* In the header, which doesn't scroll with the list. */}
            <ExpansionButtons expand={expand} />
            <div className="st-tree__actions">
              <FiltersScope value={filters}>
                <FilterSettingsButton
                  label="property-settings-button"
                  description="property-settings-description"
                  filters={propertyFilterRows}
                />
              </FiltersScope>
            </div>
          </div>
        )
      }
      // An rdf:Property to start with; the form's type field can make it an OWL property.
      create={
        term &&
        origin === "managed" && (
          <CreateButton
            types={[
              {
                ...owlMeta.property.edit,
                label: "new-property",
                kind: "property",
                type: rdf("Property"),
                links: (node) => [factory.quad(node, rdfs("domain"), term)],
                to: (segment) => `./${segment}`,
              },
            ]}
          />
        )
      }
    >
      {term && (
        <Suspense
          fallback={
            <p>
              <Localized id="class-properties-loading" />
            </p>
          }
        >
          <ExpansionContext value={expansion}>
            <FiltersScope value={filters}>
              <PropertyTree term={term} query={query} />
            </FiltersScope>
          </ExpansionContext>
        </Suspense>
      )}
    </ListDetail>
  );
}

// A tree with more rows than this keeps its branches closed when Expand all or the filter opens the
// rest: RDA's Expression inherits some 50,000 rows (sub-properties under each of their parents),
// more than the page can render. Its branches still open by hand.
const MAX_OPEN_ROWS = 3000;

// Rows, not properties: a sub-property shows under each of its super-properties.
const rowCount = (nodes: TreeNode[]): number =>
  nodes.reduce((sum, node) => sum + 1 + rowCount(node.children), 0);

function Bounded({ nodes, children }: { nodes: TreeNode[]; children: ReactNode }) {
  const { open, generation } = use(ExpansionContext);
  return (
    <ExpansionContext value={{ open: open && rowCount(nodes) <= MAX_OPEN_ROWS, generation }}>
      {children}
    </ExpansionContext>
  );
}

// The class's own properties, then per superclass what it inherits from there, muted in a section
// that names (and links to) that superclass. `query`: lowercased text a property's label or IRI
// must contain, its super-properties kept around it; empty shows all.
function PropertyTree({ term, query }: { term: Resource; query: string }) {
  const dataModel = useDataModel();
  const active = useTermParam("property");
  const termLabel = useTermLabel();
  const { toggles } = useFilters();
  const vocabularies = useVocabularies();
  const { own, inherited: allInherited, all } = usePlacedPropertyTrees(term);
  // From, Import and Prefix, as the chips above the list say.
  const place = usePropertyFilter(all);
  const allStatuses = toggles.current && toggles.deprecated;
  // With or without a property shape, as the Profile chips say; only for a data model with shapes.
  const filterShaped = vocabularies.shacl && !(toggles.shaped && toggles.unshaped);
  const matchesShaped = (property: Resource) =>
    !filterShaped ||
    toggles[constrainingShapes(dataModel, term, property).length ? "shaped" : "unshaped"];
  // Once per property: a sub-property shows under each of its super-properties, so the trees
  // repeat one many times over.
  const matched = new Map<string, boolean>();
  const matches = (node: TreeNode) => {
    const { term } = node;
    const key = termKey(term);
    let match = matched.get(key);
    if (match === undefined) {
      match =
        (allStatuses || matchesStatus(dataModel, toggles, term)) &&
        matchesShaped(term) &&
        place.matches(node) &&
        (!query ||
          termLabel(term).toLowerCase().includes(query) ||
          termTitle(term, dataModel).toLowerCase().includes(query));
      matched.set(key, match);
    }
    return match;
  };
  const filter = (nodes: TreeNode[]) =>
    query || !allStatuses || filterShaped || place.filtering ? filterTree(nodes, matches) : nodes;
  // Each row's place in the application profile.
  const aside = vocabularies.shacl
    ? (node: TreeNode) => <ProfileMark cls={term} property={node.term} />
    : undefined;
  const nodes = filter(own);
  const inherited = allInherited
    .map(({ from, nodes }) => ({ from, nodes: filter(nodes) }))
    .filter(({ nodes }) => nodes.length > 0);
  // The open property shows: the branches above it open, the first place it is in only (a
  // sub-property is under each of its super-properties), and its superclass's section if inherited.
  const ownReveals = revealPath(nodes, active);
  const revealing = ownReveals
    ? undefined
    : inherited.find(({ nodes }) => revealPath(nodes, active));
  const inheritedReveals = revealing && revealPath(revealing.nodes, active);
  // As a shape's properties: the first opens when none is, so the detail column is never empty.
  const first = own[0]?.term ?? allInherited.find(({ nodes }) => nodes.length)?.nodes[0]?.term;
  const selectFirst = <SelectFirst to={first && termToSegment(first, dataModel)} />;

  if (nodes.length === 0 && inherited.length === 0) {
    return query ? (
      <p>
        <Localized id="properties-no-match" vars={{ query }} />
      </p>
    ) : (
      selectFirst
    );
  }
  return (
    <>
      {selectFirst}
      {nodes.length > 0 && (
        <Bounded nodes={nodes}>
          <Tree
            nodes={nodes}
            linkTo={(segment) => `./${segment}`}
            aside={aside}
            reveals={ownReveals}
          />
        </Bounded>
      )}
      {inherited.map(({ from, nodes }) => (
        <InheritedProperties
          key={termKey(from)}
          from={from}
          nodes={nodes}
          filtering={!!query}
          aside={aside}
          reveals={from === revealing?.from ? inheritedReveals : undefined}
        />
      ))}
    </>
  );
}

// What one superclass passes on. It starts closed, unless a filter is on; after that it opens and
// closes by hand, and with Expand all, Collapse all and the filter, as the sidebar's sections do.
function InheritedProperties({
  from,
  nodes,
  filtering,
  aside,
  reveals,
}: {
  from: Resource;
  nodes: TreeNode[];
  filtering: boolean;
  aside?: (node: TreeNode) => ReactNode;
  // The open property is in this section: it opens, and so do the branches above it (Tree).
  reveals?: Set<TreeNode>;
}) {
  const dataModel = useDataModel();
  const termLabel = useTermLabel();
  const expansion = use(ExpansionContext);
  const reveal = !!reveals;
  const [open, setOpen] = useState(filtering || reveal);
  const [generation, setGeneration] = useState(expansion.generation);
  if (expansion.generation !== generation) {
    setGeneration(expansion.generation);
    setOpen(expansion.open);
  }
  const [revealed, setRevealed] = useState(reveal);
  if (reveal !== revealed) {
    setRevealed(reveal);
    if (reveal) setOpen(true);
  }
  const segment = termToSegment(from, dataModel);
  const origin = placementOf(dataModel, from).origin ?? "imported";

  return (
    <section className="st-inherited-properties">
      <details
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="st-manager__collapsible"
      >
        <summary>
          <h4 className="st-inherited-properties__heading">
            <Localized
              id="class-properties-inherited"
              vars={{ class: termLabel(from) }}
              elems={{ superclass: <Link to={`${classPath(origin, segment)}/properties`} /> }}
            >
              <span />
            </Localized>{" "}
            <span className="st-manager__section-count">{countNodes(nodes)}</span>
          </h4>
        </summary>
        {open && (
          <Bounded nodes={nodes}>
            <Tree
              nodes={nodes}
              linkTo={(segment) => `./${segment}`}
              aside={aside}
              reveals={reveals}
            />
          </Bounded>
        )}
      </details>
    </section>
  );
}

// A property's place in the class's application profile. Constrained: a mark linking to the (first)
// property shape for it on a shape for the class or a superclass. Otherwise a button that adds one,
// constrained as the ontology says, to the data model's own shape for the class, made first when
// there is none (addPropertyToProfile). The page stays where it is, so the next can follow.
function ProfileMark({ cls, property }: { cls: Resource; property: Resource }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  if (property.termType !== "NamedNode") return null;

  const constraints = constrainingShapes(dataModel, cls, property);
  if (constraints.length > 0) {
    const { shape, propertyShape } = constraints[0];
    const to = `${subjectPath(shapeOrigin(dataModel, shape), "shape", termToSegment(shape as Resource, dataModel))}/properties/${termToSegment(propertyShape as Resource, dataModel)}`;
    const title = l10n.getString("profile-constrained", {
      shapes: constraints.map(({ shape }) => termLabel(shape as Resource)).join(", "),
    });
    return (
      <Tooltip bare enabled placement="left" className="st-profile-mark-tooltip" tip={title}>
        <Link to={to} className="st-profile-mark st-profile-mark--in" aria-label={title}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M5 12l5 5l10 -10" />
          </svg>
        </Link>
      </Tooltip>
    );
  }

  const shape = profileShape(dataModel, cls);
  const title = shape
    ? l10n.getString("profile-add", { shape: termLabel(shape) })
    : l10n.getString("profile-add-new", { class: termLabel(cls) });
  return (
    <Tooltip bare enabled placement="left" className="st-profile-mark-tooltip" tip={title}>
      <button
        type="button"
        className="st-manager__icon-button st-profile-mark st-profile-mark--add"
        aria-label={title}
        onClick={(event) => {
          // Inside a branch's <summary>: not a toggle of the branch.
          event.preventDefault();
          commit(addPropertyToProfile(dataModel, cls, property).dataModel);
        }}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M12 5l0 14" />
          <path d="M5 12l14 0" />
        </svg>
      </button>
    </Tooltip>
  );
}

// The sidebar's chip rows, for the class's own and inherited properties (PropertyFilterChips).
function ClassPropertyChips({ term }: { term: Resource }) {
  return <PropertyFilterChips trees={usePlacedPropertyTrees(term).all} />;
}

// Where each property is declared, for the From, Import and Prefix chips: per data model and term,
// and per tree, which the property index keeps per class (RDA's run to tens of thousands of rows).
const placements = new WeakMap<object, Map<string, Placement>>();
const placedTrees = new WeakMap<TreeNode[], TreeNode[]>();

function placed(dataModel: DataModel, nodes: TreeNode[]): TreeNode[] {
  let known = placedTrees.get(nodes);
  if (known) return known;
  let byTerm = placements.get(dataModel.store);
  if (!byTerm) placements.set(dataModel.store, (byTerm = new Map()));
  const cache = byTerm;
  const place = (node: TreeNode): TreeNode => {
    const key = termKey(node.term);
    let placement = cache.get(key);
    if (!placement) cache.set(key, (placement = placementOf(dataModel, node.term)));
    return { ...node, ...placement, children: node.children.map(place) };
  };
  known = nodes.map(place);
  placedTrees.set(nodes, known);
  return known;
}

// The class's own properties and what it inherits, with where each is declared; `all` both.
function usePlacedPropertyTrees(term: Resource) {
  const dataModel = useDataModel();
  const own = placed(dataModel, useClassPropertyTree(term));
  const inherited = useInheritedPropertyTrees(term).map(({ from, nodes }) => ({
    from,
    nodes: placed(dataModel, nodes),
  }));
  return { own, inherited, all: [...own, ...inherited.flatMap(({ nodes }) => nodes)] };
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

// After the list's title: its own properties, then the inherited ones (the tab counts both together).
function OwnCount({ term }: { term: Resource }) {
  const own = countNodes(useClassPropertyTree(term));
  const inherited = useInheritedPropertyTrees(term).reduce(
    (sum, { nodes }) => sum + countNodes(nodes),
    0,
  );
  return <PropertyCount kind="class" own={own} inherited={inherited} />;
}

// Its own and its inherited properties together.
function Count({ term }: { term: Resource }) {
  const own = countNodes(useClassPropertyTree(term));
  const inherited = useInheritedPropertyTrees(term).reduce(
    (sum, { nodes }) => sum + countNodes(nodes),
    0,
  );
  return <PropertyCount kind="class" own={own} inherited={inherited} total />;
}
