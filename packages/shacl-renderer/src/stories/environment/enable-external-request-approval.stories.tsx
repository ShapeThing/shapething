import type { StoryObj } from "@storybook/react-vite";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import { factory } from "@/helpers/factory.ts";
import { forgetRequestDecisions } from "@/helpers/requestGuard.ts";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";

type Story = StoryObj<ShaclRendererProps>;

// Environment.enableExternalRequestApproval: the renderer contacts no other origin than the page's
// own until the user allows it, in the panel above the form (helpers/requestGuard.ts). Here two
// origins are asked for: a vocabulary the property's label is dereferenced from
// (enableMissingPropertyNameDereferencing; stubbed, as in cors-proxy-url.stories.tsx) and the host
// of the photo. Image resizing is off, so the photo's own host is asked for rather than wsrv.nl.
const VOCABULARY_TERM = "http://vocabulary-demo.example/terms/name";
const PHOTO =
  "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Beef_Wellington_2019.jpg/960px-Beef_Wellington_2019.jpg";

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix ex: <http://example.org/> .
  ex:RecipeShape a sh:NodeShape ;
    sh:targetClass ex:Recipe ;
    sh:property [ sh:path <${VOCABULARY_TERM}> ; sh:datatype xsd:string ; sh:order 1 ] ;
    sh:property [ sh:path ex:photo ; sh:name "Photo"@en ; sh:nodeKind sh:IRI ;
                  shui:viewer shui:ImageViewer ; sh:order 2 ] .
`;

const dataGraph = `
  @prefix ex: <http://example.org/> .
  ex:wellington a ex:Recipe ;
    <${VOCABULARY_TERM}> "Mushroom Wellington" ;
    ex:photo <${PHOTO}> .
`;

let vocabularyFetches = 0;

function stubVocabulary(): void {
  vocabularyFetches = 0;
  const original = globalThis.fetch.bind(globalThis);
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const href = input instanceof Request ? input.url : input.toString();
    if (href.startsWith(VOCABULARY_TERM)) {
      vocabularyFetches++;
      return new Response(
        `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> . <${VOCABULARY_TERM}> rdfs:label "Name"@en .`,
        { status: 200, headers: { "content-type": "text/turtle" } },
      );
    }
    return original(input as RequestInfo, init);
  });
}

export default {
  title: "Environment/enableExternalRequestApproval",
  component: ShaclRenderer,
};

const args: ShaclRendererProps = {
  shapesGraph,
  dataGraph,
  focusNode: factory.namedNode("http://example.org/wellington"),
  nodeShapes: [factory.namedNode("http://example.org/RecipeShape")],
  mode: "view",
  enableMissingPropertyNameDereferencing: true,
  enableImageResizing: false,
  enableExternalRequestApproval: true,
};

const loaders = [
  async () => {
    // Every run starts undecided: the decisions are remembered in localStorage.
    forgetRequestDecisions();
    stubVocabulary();
    return {};
  },
];

const PANEL = { name: "This page wants to load content from other websites" };

// To try by hand: no play function, which Storybook would run and answer the panel with.
export const enableExternalRequestApproval: Story = {
  name: "Other origins are only contacted once allowed",
  args,
  loaders,
};

export const allowAndBlock: Story = {
  name: "Allowing lets the held request go on, blocking leaves the image out",
  args,
  loaders,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const panel = within(await canvas.findByRole("region", PANEL));
    // The label's dereferencing is held, so the form waits: nothing was fetched or shown yet.
    const vocabularyRow = (await panel.findByText("vocabulary-demo.example")).closest("li")!;
    expect(vocabularyFetches).toBe(0);
    expect(canvas.queryByText("Mushroom Wellington")).toBeNull();

    // Allowed: the held request goes on, and the label comes from the vocabulary.
    await userEvent.click(
      within(vocabularyRow as HTMLElement).getByRole("button", { name: "Allow" }),
    );
    await canvas.findByText("Name");
    expect(vocabularyFetches).toBeGreaterThan(0);

    // Then the photo's host is asked for, and not loaded meanwhile. (A new panel: it is left out
    // while nothing is asked for.)
    const photoPanel = within(await canvas.findByRole("region", PANEL));
    const photoRow = (await photoPanel.findByText("upload.wikimedia.org")).closest("li")!;
    expect(canvasElement.querySelector("img")).toBeNull();

    // Blocked: the photo is left out, and nothing is asked any more.
    await userEvent.click(within(photoRow as HTMLElement).getByRole("button", { name: "Block" }));
    await waitFor(() => expect(canvas.queryByRole("region", PANEL)).toBeNull());
    expect(canvasElement.querySelector("img")).toBeNull();
  },
};
