import type { StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// ShaclRendererProps.formActions: the embedder's own buttons in edit mode's footer, before the
// submit button - e.g. Delete and Cancel for the resource being edited.
export default {
  title: "Environment/formActions",
  component: ShaclRenderer,
};

export const formActions: Story = {
  name: "The embedder's buttons in the footer, before the submit button",
  args: {
    shapesGraph: `
      @prefix sh: <http://www.w3.org/ns/shacl#> .
      @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:shape a sh:NodeShape ; sh:targetClass schema:Person ;
        sh:property [ sh:name "Name"@en ; sh:path schema:name ; sh:datatype xsd:string ] .
    `,
    dataGraph: `
      @prefix schema: <http://schema.org/> .
      @prefix ex: <http://example.org/> .
      ex:data a schema:Person ; schema:name "Hendrik" .
    `,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    focusNode: factory.namedNode("http://example.org/data"),
    formActions: (
      <>
        <button type="button" className="st-button">
          Delete
        </button>
        <button type="button" className="st-button">
          Cancel
        </button>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const update = await canvas.findByRole("button", { name: "Update" }, { timeout: 5000 });
    const footer = update.closest(".st-edit-mode--actions") as HTMLElement;
    const buttons = within(footer)
      .getAllByRole("button")
      .map((button) => button.textContent);
    // Before the submit button, in the order given.
    expect(buttons.indexOf("Delete")).toBeLessThan(buttons.indexOf("Cancel"));
    expect(buttons.indexOf("Cancel")).toBeLessThan(buttons.indexOf("Update"));
    expect(within(footer).getByRole("button", { name: "Delete" })).toBeVisible();
  },
};
