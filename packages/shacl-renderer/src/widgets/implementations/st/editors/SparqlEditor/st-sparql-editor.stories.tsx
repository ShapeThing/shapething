import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment, type SubmitResult } from "@/environment.ts";
import { sh } from "@/helpers/namespaces.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:SparqlEditor is a ShapeThing-original editor, not part of the SHACL 1.2 Core spec or the shui:
// extension proposal - colocated with its implementation (see widget.tsx). A literal holding a
// SPARQL query (here an sh:select) in a CodeMirror editor; the prefixes its sh:prefixes declares
// count as declared. Opt-in only, through shui:editor.
export default {
  title: "Specifications/ShapeThing (living document)/Editors/st:SparqlEditor",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

let submitResult: SubmitResult | undefined;
const onSubmit = (result: SubmitResult) => {
  submitResult = result;
};

export const stSparqlEditor: Story = {
  name: "A SELECT query, using a prefix sh:prefixes declares",
  args: { ...argsByTestFile("st-sparql-editor.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    await waitFor(
      () => expect(canvasElement.querySelector(".st-sparql-editor .cm-content")).not.toBeNull(),
      { timeout: 5000 },
    );
    const editor = canvasElement.querySelector(".st-sparql-editor")!;
    // Highlighted: SELECT is a keyword token, ?value a variable token.
    await waitFor(() => expect(editor.querySelector(".tok-keyword")?.textContent).toBe("SELECT"));
    expect(editor.querySelector(".tok-variableName")).not.toBeNull();

    // skos: is declared through sh:prefixes, not in the query: no parse error is reported.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(editor.querySelector(".cm-lint-marker-error")).toBeNull();

    // Typing and leaving the editor writes the query back.
    const content = editor.querySelector<HTMLElement>(".cm-content")!;
    await userEvent.click(content);
    await userEvent.keyboard("{Control>}{End}{/Control} LIMIT 10");
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Update" }));
    await waitFor(() => {
      if (!submitResult) throw new Error("onSubmit has not fired yet");
      const query = submitResult.dataGraph.getQuads(null, sh("select"))[0]?.object.value;
      expect(query?.endsWith("LIMIT 10")).toBe(true);
    });
  },
};
