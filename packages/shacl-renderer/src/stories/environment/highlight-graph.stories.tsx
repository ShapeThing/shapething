import { useState } from "react";
import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.highlightGraph (view mode): the values that are also in this graph are marked, the
// collapsed group or tab they are in opens, and the first one scrolls into view.
export default {
  title: "Environment/highlightGraph",
  component: ShaclRenderer,
};

const prefixes = `
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix ex: <http://example.org/> .
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix st: <http://shapething.com/> .
`;

const shapesGraph = `${prefixes}
  ex:SoupShape a sh:NodeShape ;
    sh:property [ sh:name "Name"@en ; sh:path ex:name ; sh:datatype xsd:string ; sh:order 0 ] ;
    sh:property [ sh:name "Origin"@en ; sh:path ex:origin ; sh:datatype xsd:string ; sh:group ex:first ] ;
    sh:property [ sh:name "Season"@en ; sh:path ex:season ; sh:datatype xsd:string ; sh:group ex:second ] ;
    sh:property [ sh:name "Ingredient"@en ; sh:path ex:ingredient ; sh:datatype xsd:string ; sh:group ex:closed ] .
  ex:first a st:TabbedPropertyGroup ; sh:name "First"@en ; sh:order 1 .
  ex:second a st:TabbedPropertyGroup ; sh:name "Second"@en ; sh:order 2 .
  ex:closed a st:CollapsiblePropertyGroup ; st:collapsed true ; sh:name "Closed"@en ; sh:order 3 .
`;

const dataGraph = `${prefixes}
  ex:soup ex:name "Pea soup" ; ex:origin "Fenland" ; ex:season "Winter" ; ex:ingredient "Leek", "Peas" .
`;

const highlight = (triples: string) => `${prefixes} ex:soup ${triples} .`;

function Buttons(props: ShaclRendererProps) {
  const [highlightGraph, setHighlightGraph] = useState(props.highlightGraph);
  return (
    <>
      <button type="button" onClick={() => setHighlightGraph(highlight(`ex:season "Winter"`))}>
        Point out the season
      </button>
      <button type="button" onClick={() => setHighlightGraph(undefined)}>
        Nothing
      </button>
      {/* Far enough down to have to scroll. */}
      <div style={{ height: "120vh" }} />
      <ShaclRenderer {...props} highlightGraph={highlightGraph} />
    </>
  );
}

export const markedValues: Story = {
  name: "Marks values, and opens the group or tab they are in",
  render: (props) => <Buttons {...props} />,
  args: {
    shapesGraph,
    dataGraph,
    highlightGraph: highlight(`ex:ingredient "Peas" ; ex:name "Not its name"`),
    mode: "view",
    nodeShapes: [factory.namedNode("http://example.org/SoupShape")],
    focusNode: factory.namedNode("http://example.org/soup"),
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const marked = () =>
      [...canvasElement.querySelectorAll("[data-highlight]")].map((element) =>
        element.textContent?.trim(),
      );
    const inView = () => {
      const { top, bottom } = canvasElement
        .querySelector("[data-highlight]")!
        .getBoundingClientRect();
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(window.innerHeight);
    };

    // Only the triple that is in the data, in the group that starts closed.
    await waitFor(() => expect(marked()).toEqual(["Peas"]));
    const details = canvasElement.querySelector("details")!;
    await waitFor(() => expect(details.open).toBe(true));
    await waitFor(inView);

    // A new graph: in the tab that wasn't open, in the same page.
    await userEvent.click(canvas.getByText("Point out the season"));
    await waitFor(() => expect(marked()).toEqual(["Winter"]));
    await waitFor(inView);
    expect(canvasElement.querySelector("details")).toBe(details);

    // Another tab can still be picked.
    await userEvent.click(canvas.getByRole("tab", { name: "First" }));
    await expect(canvas.findByText("Fenland")).resolves.toBeVisible();

    await userEvent.click(canvas.getByText("Nothing"));
    await waitFor(() => expect(marked()).toEqual([]));
  },
};
