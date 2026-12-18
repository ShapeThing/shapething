import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Specifications/SHACL UI 1.2/10. Built-in Widgets/10.1 Editors/10.1.9 shui:IRIEditor",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const shuiIRIEditor: Story = {
  name: "Free-text IRI entry",
  args: argsByTestFile("10.1.9 shui-iri-editor.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // A non-image IRI (https://example.org/more-info) must not render a preview thumbnail.
    expect(canvasElement.querySelector(".st-iri-editor__preview")).toBeNull();

    // An already-set value starts collapsed to its resolved label (here the humanized local name,
    // since the IRI has no rdfs:label) followed by its prefixed IRI (here the full IRI, since no
    // known prefix matches https://example.org/), not the raw input.
    expect(canvas.queryByRole("combobox", { name: "See also" })).toBeNull();
    const display = await canvas.findByRole("button", { name: "See also" });
    expect(display).toHaveTextContent("more info");
    expect(display.querySelector(".st-iri-editor__display-iri")).toHaveTextContent(
      "https://example.org/more-info",
    );
    expect(display).toHaveAttribute("title", "https://example.org/more-info");

    // Clicking it opens the input on the full IRI, focused and ready to edit.
    await userEvent.click(display);
    const input = await canvas.findByRole("combobox", { name: "See also" });
    expect(input).toHaveValue("https://example.org/more-info");
    expect(input).toHaveFocus();

    // Blurring without changing anything collapses it back to the display text.
    await userEvent.tab();
    expect(canvas.queryByRole("combobox", { name: "See also" })).toBeNull();
    expect(await canvas.findByRole("button", { name: "See also" })).toHaveTextContent("more info");
  },
};

export const shuiIRIEditorImagePreview: Story = {
  name: "An image-extension IRI previews as a thumbnail",
  args: argsByTestFile("10.1.9.a shui-iri-editor-image-preview.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // The preview renders off the committed term value directly - it's visible even while the
    // field itself is still collapsed to its display text, not opened into the input.
    const display = await canvas.findByRole("button", { name: "Photo URL" });
    expect(display).toHaveAttribute("title", expect.stringMatching(/hendrik\.svg$/));

    const preview = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLImageElement>(
        ".st-iri-editor__preview-image",
      );
      if (!element) throw new Error("Could not find the image preview");
      return element;
    });
    expect(preview.src).toMatch(/hendrik\.svg$/);
  },
};

export const shuiIRIEditorSuggestions: Story = {
  name: "Autocomplete suggests IRIs already used elsewhere in the graph",
  args: argsByTestFile("10.1.9.b shui-iri-editor-suggestions.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // ex:relatedProject <http://example.org/project-alpha> lives elsewhere in this fixture's data
    // graph (not on "See also" itself) - knownIris() scans every quad position across the whole
    // graph, not just this property's own values, so it still shows up here.
    const seeAlsoField = await canvas.findByRole("combobox", { name: "See also" });
    await userEvent.type(seeAlsoField, "project-alpha");

    const suggestion = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('[data-group="local"]');
      if (!element) throw new Error("Could not find the 'already in use' suggestion");
      return element;
    });
    expect(suggestion.textContent).toContain("http://example.org/project-alpha");

    await userEvent.click(suggestion);

    // Committed immediately (no Save button - this is a live-editing widget, unlike
    // PathItemModal's own add/edit form), so the field's value is the full IRI right away.
    expect(seeAlsoField).toHaveValue("http://example.org/project-alpha");

    // A field scoping its LOV half via st:iriType (see iriType.ts) still offers the very same
    // local match - st:iriType only ever restricts the remote LOV search, never the local
    // "already in use" half (see useLovSuggestions.ts).
    const relatedTypeField = await canvas.findByRole("combobox", { name: "Related type" });
    await userEvent.type(relatedTypeField, "project-alpha");
    await waitFor(() => {
      const element = canvasElement.querySelectorAll<HTMLElement>('[data-group="local"]');
      if (element.length === 0) throw new Error("Could not find the 'already in use' suggestion");
    });
  },
};

export const shuiIRIEditorSuggestedValues: Story = {
  name: "st:suggestedValues are offered first",
  args: argsByTestFile("10.1.9.c shui-iri-editor-suggested-values.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Each row shows the IRI either as is or compacted plus in full - its text always ends with it.
    const suggestedTexts = () =>
      [...canvasElement.querySelectorAll<HTMLElement>('[data-group="suggested"]')].map(
        (element) => element.textContent?.match(/http:\/\/example\.org\/[\w-]+$/)?.[0],
      );

    // A bare focus - nothing typed yet - already lists every suggested value, in the shape's order.
    const field = await canvas.findByRole("combobox", { name: "License" });
    await userEvent.click(field);
    await waitFor(() =>
      expect(suggestedTexts()).toEqual([
        "http://example.org/cc-by",
        "http://example.org/cc-by-sa",
        "http://example.org/mit",
      ]),
    );
    expect(canvas.getByText("Suggested")).toBeInTheDocument();
    expect(canvas.getByText("MIT License")).toBeInTheDocument();

    // Typing narrows them with the same prefix match as the "already in use" group.
    await userEvent.type(field, "cc-by");
    await waitFor(() =>
      expect(suggestedTexts()).toEqual(["http://example.org/cc-by", "http://example.org/cc-by-sa"]),
    );

    // Picking one commits it right away.
    const option = canvasElement.querySelectorAll<HTMLElement>('[data-group="suggested"]')[1];
    await userEvent.click(option);
    expect(field).toHaveValue("http://example.org/cc-by-sa");
  },
};

// A st:suggestedValues bundle (an item with an rdf:value list): one row, under its label, that
// adds every one of its values at once.
export const shuiIRIEditorSuggestedValuesBundle: Story = {
  name: "st:suggestedValues bundle adds all its values",
  args: argsByTestFile("10.1.9.d shui-iri-editor-suggested-values-bundle.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = await canvas.findByRole("combobox", { name: "Builds on" });
    await userEvent.click(field);

    // The bundle comes first in the "Suggested" group, with how many values it adds.
    const bundle = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>('[data-group="bundle"]');
      if (!element) throw new Error("Could not find the bundle row");
      return element;
    });
    expect(bundle).toHaveTextContent("Shelfmark cataloguing");
    // Fluent isolates the number with bidi marks.
    expect(bundle).toHaveTextContent(/4\W* values/);
    expect(canvas.getByText("Suggested")).toBeInTheDocument();

    await userEvent.click(bundle);
    await waitFor(() =>
      expect(
        [...canvasElement.querySelectorAll<HTMLElement>(".st-iri-editor__display")]
          .map((display) => display.title)
          .sort(),
      ).toEqual([
        "http://example.org/shelfmark-agents",
        "http://example.org/shelfmark-places",
        "http://example.org/shelfmark-terms",
        "http://example.org/shelfmark-works",
      ]),
    );
  },
};

// st:searchValues (a host handing in IRIs to search, e.g. a project's graphs): searched alongside
// the known IRIs, but only once something is typed, and in their own group - never in the list a
// bare focus shows (unlike st:suggestedValues, see shuiIRIEditorSuggestedValues above).
export const shuiIRIEditorSearchValues: Story = {
  name: "st:searchValues are searched, in their own group (not suggested)",
  args: argsByTestFile("10.1.9.f shui-iri-editor-search-values.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = await canvas.findByRole("combobox", { name: "Project graph" });

    // A bare focus shows nothing: a search value is not an offered suggestion.
    await userEvent.click(field);
    expect(canvasElement.querySelector('[data-group="search"]')).toBeNull();
    expect(canvas.queryByText("Suggested")).toBeNull();

    // Typing searches them, under the group the shape named (here the host's label).
    await userEvent.type(field, "graph");
    const results = await waitFor(() => {
      const found = canvasElement.querySelectorAll<HTMLElement>('[data-group="search"]');
      if (found.length === 0) throw new Error("No search values offered");
      return [...found];
    });
    expect(canvas.getByText("Graphs in this project")).toBeInTheDocument();
    expect(results.map((element) => element.textContent)).toEqual([
      expect.stringContaining("http://example.org/model-graph"),
      expect.stringContaining("http://example.org/data-graph"),
    ]);

    // Picking one commits it right away, like any other result.
    await userEvent.click(results[0]);
    expect(field).toHaveValue("http://example.org/model-graph");
  },
};

export const shuiIRIEditorSuggestionsByLabel: Story = {
  name: "Autocomplete finds an IRI by a word of its label, and shows that label",
  args: {
    ...argsByTestFile("10.1.9.e shui-iri-editor-suggestions-by-label.ttl", import.meta.url),
    contentLanguage: "en-GB",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = await canvas.findByRole("combobox", { name: "Kind" });
    await userEvent.type(field, "expr");

    const suggestions = await waitFor(() => {
      const found = canvasElement.querySelectorAll<HTMLElement>('[data-group="local"]');
      if (found.length === 0) throw new Error("No suggestion for a label match");
      return [...found];
    });
    // Only C10006: "manifestation" has no word starting with "expr".
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].textContent).toContain("expression");
    expect(suggestions[0].textContent).toContain("http://example.org/C10006");

    await userEvent.click(suggestions[0]);
    expect(field).toHaveValue("http://example.org/C10006");
  },
};
