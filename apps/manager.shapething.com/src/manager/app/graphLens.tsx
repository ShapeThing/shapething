import { Localized } from "@fluent/react";
import { createContext, use, useId, type ReactNode } from "react";
import { useLocation, useMatch, useNavigate } from "react-router";
import { useGraphTypes, type GraphLens } from "./graphTypes.ts";
import { usePerspective } from "./paths.ts";
import { useStored } from "./storage.ts";

// The side of the graph on screen, for a graph that has more than one: a graph typed both a
// sh:ShapesGraph (or an owl:Ontology) and a sh:DataGraph is a data model and data in one, and the
// sidebar can only show one of them at a time.
export type GraphLensChoice = {
  lens: GraphLens;
  // The sides this graph has, in the order the tabs show them; one for most graphs.
  lenses: GraphLens[];
  setLens: (lens: GraphLens) => void;
};

const GraphLensContext = createContext<GraphLensChoice | undefined>(undefined);

const lensLabels: Record<GraphLens, string> = {
  "data-model": "lens-data-model",
  data: "lens-data",
};

const lensValues: GraphLens[] = ["data-model", "data"];

// Nothing stored, or a side this graph does not have: it takes the first side instead.
const parseLens = (stored: string | null) => lensValues.find((lens) => lens === stored);
// No choice made is stored as none.
const serializeLens = (lens: GraphLens | undefined) => lens ?? "";

// The chosen side, kept per browser and graph (storage.ts), above the sidebar and the page so both
// follow it. A graph with one side has nothing to choose: that side it is, whatever was stored.
export function GraphLensProvider({ children }: { children: ReactNode }) {
  const { lenses } = useGraphTypes();
  const [chosen, setLens] = useStored("st-graph-lens", parseLens, serializeLens);
  // A page of one side, linked to or reloaded, shows that side whatever was last chosen: the URL
  // says where you are. Only the graph's own page leaves it to the choice.
  const preferred = useRouteLens() ?? chosen;
  const lens = preferred && lenses.includes(preferred) ? preferred : lenses[0]!;
  return <GraphLensContext value={{ lens, lenses, setLens }}>{children}</GraphLensContext>;
}

// The side the route is in: a resource page is the data side, a perspective's page the data model's.
// Undefined for the pages both sides share, such as the graph's own.
function useRouteLens(): GraphLens | undefined {
  const inData = useMatch("/data/*");
  const perspective = usePerspective();
  if (inData) return "data";
  return perspective ? "data-model" : undefined;
}

export function useGraphLens(): GraphLensChoice {
  const choice = use(GraphLensContext);
  if (!choice) throw new Error("useGraphLens needs a GraphLensProvider");
  return choice;
}

// At the top of the sidebar, for a graph that is a data model and a data graph at once: its model
// side (classes and shapes) or its data side (the resources its shapes describe). Nothing for a
// graph with one side. Switching goes to the graph's own page, the one page both sides share.
export function GraphLensTabs() {
  const { lens, lenses, setLens } = useGraphLens();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const id = useId();
  if (lenses.length < 2) return null;

  return (
    <Localized id="graph-lens" attrs={{ "aria-label": true }}>
      <nav className="st-section__tabs st-manager__lens-tabs" role="tablist">
        {lenses.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${id}-${value}`}
            aria-selected={lens === value}
            onClick={() => {
              setLens(value);
              // The page open belongs to the side being left: the graph's own page is where both meet.
              if (value !== lens && pathname !== "/") navigate("/");
            }}
          >
            <Localized id={lensLabels[value]} />
          </button>
        ))}
      </nav>
    </Localized>
  );
}
