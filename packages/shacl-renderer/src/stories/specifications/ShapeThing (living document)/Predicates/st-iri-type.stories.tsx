import type { StoryObj } from "@storybook/react-vite";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { LOV_MIRROR_URL } from "@/helpers/lovTermSearch.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:iriType limits shui:IRIEditor's vocabulary (LOV) suggestions to classes (rdfs:Class) or to
// properties (rdf:Property); without it, both are suggested (see IRIEditor/iriType.ts).
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:iriType",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

// The vocabulary the LOV mirror answers with in the test below, instead of the network: two
// classes and two properties of a made-up "menagerie" vocabulary.
const namespace = "http://example.org/menagerie#";
const vocabulary = `
  @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix owl: <http://www.w3.org/2002/07/owl#> .
  @prefix m: <${namespace}> .
  m:Animal a rdfs:Class .
  m:Enclosure a owl:Class .
  m:feeds a rdf:Property .
  m:keeper a owl:ObjectProperty .
`;

export const stIriType: Story = {
  name: "Suggestions are only classes, only properties, or both",
  args: argsByTestFile("st-iri-type.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const realFetch = window.fetch.bind(window);
    spyOn(window, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url === `${LOV_MIRROR_URL}by-prefix/menagerie/meta.json`) {
        return Promise.resolve(new Response(JSON.stringify({ namespace })));
      }
      if (url === `${LOV_MIRROR_URL}by-prefix/menagerie/ontology.ttl`) {
        return Promise.resolve(new Response(vocabulary));
      }
      return realFetch(input, init);
    });

    const suggestionsFor = async (field: string) => {
      const input = await canvas.findByRole("combobox", { name: field }, { timeout: 5000 });
      await userEvent.type(input, "menagerie:");
      let names: (string | null | undefined)[] = [];
      await waitFor(() => {
        names = [
          ...canvasElement.querySelectorAll<HTMLElement>(
            '[data-group="lov"] .st-iri-editor-option__name',
          ),
        ].map((name) => name.firstChild?.textContent);
        expect(names.length).toBeGreaterThan(0);
      });
      await userEvent.keyboard("{Escape}");
      return names;
    };

    await expect(suggestionsFor("Class")).resolves.toEqual([
      "menagerie:Animal",
      "menagerie:Enclosure",
    ]);
    await expect(suggestionsFor("Predicate")).resolves.toEqual([
      "menagerie:feeds",
      "menagerie:keeper",
    ]);
    await expect(suggestionsFor("Term")).resolves.toEqual([
      "menagerie:Animal",
      "menagerie:Enclosure",
      "menagerie:feeds",
      "menagerie:keeper",
    ]);
  },
};
