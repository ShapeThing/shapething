import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title:
    "Specifications/SHACL UI 1.2/10. Built-in Widgets/10.1 Editors/10.1.1 shui:AutoCompleteEditor",
  component: ShaclRenderer,
};

export const shuiAutoCompleteEditor: Story = {
  name: "Auto-complete by class instances",
  args: argsByTestFile("10.1.1 shui-auto-complete-editor.ttl", import.meta.url),
};

export const shuiAutoCompleteEditorFederatedSearch: Story = {
  name: "Federated search (shui:searchQuery)",
  args: argsByTestFile("10.1.1 shui-auto-complete-editor-federated-search.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // The federated-search globe icon carries its own Tooltip, nested inside the same <label> as
    // FormElement's labelTitle (the property's SPARQL path, shown as a debug Tooltip too) - they
    // must never both show at once for the same hover (see FormElement's labelSuffix, which keeps
    // the icon's Tooltip a sibling of labelTitle's rather than nesting it inside).
    const searchIcon = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(".st-property-search-icon");
      if (!element) throw new Error("Could not find the federated search icon");
      return element;
    });

    // Scoped to the property's own <label> (not just the first .st-form-element__label-text in
    // the canvas) - ShaclRenderer's interface-language switcher above the property has its own,
    // unrelated one.
    const propertyLabel = searchIcon.closest("label");
    const labelText = propertyLabel?.querySelector<HTMLElement>(".st-form-element__label-text");
    if (!labelText) throw new Error("Could not find the property's own label text");

    await userEvent.hover(labelText);
    await expect(canvas.findByText(/favouritePhilosopher/)).resolves.toBeVisible();
    let tooltips = canvasElement.querySelectorAll(".tooltip");
    expect(tooltips).toHaveLength(1);
    expect(tooltips[0].textContent).not.toContain("external data source");
    await userEvent.unhover(labelText);

    await userEvent.hover(searchIcon);
    await expect(
      canvas.findByText("This field searches an external data source"),
    ).resolves.toBeVisible();
    tooltips = canvasElement.querySelectorAll(".tooltip");
    expect(tooltips).toHaveLength(1);
    expect(tooltips[0].textContent).not.toContain("favouritePhilosopher");
    // Lists every SERVICE endpoint the shui:searchQuery reaches, deduped (the fixture's query
    // uses dbpedia in two SERVICE clauses).
    expect(tooltips[0].querySelector(".st-property-search-endpoints")?.textContent).toBe(
      "https://dbpedia.org/sparql",
    );

    // Play functions also run when the story is simply opened in Storybook - leave the pointer
    // off the icon so its tooltip doesn't stay open there.
    await userEvent.unhover(searchIcon);
    await waitFor(() => expect(canvasElement.querySelectorAll(".tooltip")).toHaveLength(0));
  },
};

// st:suggestedValues: offered as soon as the (still empty) search box is focused, replaced by
// ordinary sh:class search results once something is typed.
export const shuiAutoCompleteEditorSuggestedValues: Story = {
  name: "Suggested values before typing (st:suggestedValues)",
  args: argsByTestFile("10.1.1 shui-auto-complete-editor-suggested-values.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editButton = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLButtonElement>(
        ".st-autocomplete .st-edit-button",
      );
      if (!element) throw new Error("Could not find the AutoCompleteEditor search button");
      return element;
    });
    await userEvent.click(editButton);

    const listbox = await canvas.findByRole("listbox");
    await waitFor(() => {
      const labels = within(listbox)
        .getAllByRole("option")
        .filter((option) => !option.classList.contains("st-autocomplete__result--create"))
        .map((option) => option.textContent?.trim());
      expect(labels).toEqual(["Netherlands", "Belgium"]);
    });

    // Typed text is highlighted inside each result (<mark>), so match on the option's whole text.
    await userEvent.keyboard("Germ");
    await waitFor(() => {
      const labels = within(canvas.getByRole("listbox"))
        .getAllByRole("option")
        .filter((option) => !option.classList.contains("st-autocomplete__result--create"))
        .map((option) => option.textContent?.trim());
      expect(labels).toEqual(["Germany"]);
    });
  },
};

// st:ColorRole (see resolution/label.ts's valueNodeColor): a ClassificationRole value's chip
// (here, the "Transport" skos:ConceptScheme) is colored via a swatch property declared on a shape
// targeting *its own* rdf:type - resolved independently of the property's own sh:class/sh:node.
export const shuiAutoCompleteEditorColorRole: Story = {
  name: "Classification chip colored via st:ColorRole (resolved off its own class)",
  args: argsByTestFile("10.1.1 shui-auto-complete-editor-color-role.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.findByText("Transport")).resolves.toBeVisible();
    const chip = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(".st-value-chip");
      if (!element) throw new Error("Could not find the classification chip");
      return element;
    });

    expect(chip.className).toContain("st-value-chip--colored--1");
    expect(chip.style.getPropertyValue("--color-0")).toBe("#22c55e");
  },
};

// A value with two shui:ClassificationRole values (ex:bicycle is skos:inScheme both the "Transport"
// and the "Sport" skos:ConceptScheme) shows one chip per classification next to its label.
export const shuiAutoCompleteEditorMultipleClassifications: Story = {
  name: "Selected value with two classifications (shui:ClassificationRole)",
  args: argsByTestFile(
    "10.1.1 shui-auto-complete-editor-multiple-classifications.ttl",
    import.meta.url,
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.findByText("Bicycle")).resolves.toBeVisible();
    await waitFor(() => {
      const chips = [...canvasElement.querySelectorAll<HTMLElement>(".st-value-chip")].map((chip) =>
        chip.textContent?.trim(),
      );
      expect(chips.sort()).toEqual(["Sport", "Transport"]);
    });
  },
};

// Past two classifications (ClassificationChip's VISIBLE_CLASSIFICATIONS), the rest collapse into
// one "+N" chip - ex:bicycle is in five schemes, so "Health" and "Leisure" (first by label) get
// their own chip and a "+3" chip's tooltip lists the remaining three.
export const shuiAutoCompleteEditorManyClassifications: Story = {
  name: "Selected value with five classifications, collapsed past two (shui:ClassificationRole)",
  args: argsByTestFile(
    "10.1.1 shui-auto-complete-editor-many-classifications.ttl",
    import.meta.url,
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.findByText("Bicycle")).resolves.toBeVisible();
    const chipLabels = () =>
      [
        ...canvasElement.querySelectorAll<HTMLElement>(
          ".st-autocomplete-option__label .st-value-chip",
        ),
      ]
        .filter((chip) => !chip.closest(".tooltip"))
        .map((chip) => chip.textContent?.trim());
    await waitFor(() => expect(chipLabels()).toEqual(["Health", "Leisure", "+3"]));

    await userEvent.hover(canvas.getByText("+3"));
    const tooltip = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(".tooltip");
      if (!element) throw new Error("Could not find the +3 chip's tooltip");
      return element;
    });
    await waitFor(() =>
      expect(
        [...tooltip.querySelectorAll(".st-value-chip")].map((chip) => chip.textContent?.trim()),
      ).toEqual(["Sport", "Transport", "Urban planning"]),
    );
    // The tooltip sits above a chip only a few characters wide - its chips still have to show their
    // whole label rather than ellipsizing down to the tooltip's own width.
    for (const label of tooltip.querySelectorAll<HTMLElement>(".st-value-chip__label")) {
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    }

    // Play functions also run when the story is simply opened in Storybook - leave the pointer
    // off the chip so its tooltip doesn't stay open there.
    await userEvent.unhover(canvas.getByText("+3"));
    await waitFor(() => expect(canvasElement.querySelector(".tooltip")).toBeNull());

    // By keyboard: focus opens it, Tab goes on through the chips in it, and it closes after the last.
    const more = canvas.getByText("+3").closest<HTMLElement>(".st-value-chip")!;
    more.focus();
    await expect(more).toHaveFocus();
    for (const name of ["Sport", "Transport", "Urban planning"]) {
      await userEvent.tab();
      expect(document.activeElement?.closest(".tooltip .st-value-chip")?.textContent).toBe(name);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await waitFor(() => expect(canvasElement.querySelector(".tooltip")).toBeNull());
  },
};

export const shuiAutoCompleteEditorInvalidSearchResults: Story = {
  name: "Search results outside sh:in are filtered out (spec §10.2)",
  args: argsByTestFile(
    "10.1.1 shui-auto-complete-editor-invalid-search-results.ttl",
    import.meta.url,
  ),
};

// Environment.enableFacetSearchForAutocomplete: the search icon opens a facet-search modal (a
// nested ShaclRenderer in facet mode, scoped to ex:Country) instead of the ordinary inline
// typeahead, since the shape of ex:Country has st:FacetRole properties. Its results
// render as Teaser cards (not AutoCompleteOption, which stays reserved for the currently selected
// value/inline dropdown), each including its own shui:DescriptionRole blurb.
export const shuiAutoCompleteEditorFacetSearch: Story = {
  name: "Facet search modal (Environment.enableFacetSearchForAutocomplete)",
  args: {
    ...argsByTestFile("10.1.1 shui-auto-complete-editor-facet-search.ttl", import.meta.url),
    enableFacetSearchForAutocomplete: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // ex:Netherlands is already this Person's ex:bornIn - clicking the search icon (rather than
    // the empty-state placeholder, see the other stories above) opens the facet-search modal, not
    // the inline typeahead, since canFacetSearch is true here.
    await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));

    const dialog = await canvas.findByRole("dialog");
    const dialogScope = within(dialog);
    await expect(
      dialogScope.findByRole("heading", { name: /Select a value for.*Born in/ }),
    ).resolves.toBeVisible();

    // Every ex:Country instance shows up as a selectable result before any facet is touched, each
    // as a Teaser card - including its own shui:DescriptionRole blurb (ex:blurb), not just its label.
    await expect(dialogScope.findByText("Netherlands")).resolves.toBeVisible();
    await expect(dialogScope.findByText("Germany")).resolves.toBeVisible();
    await expect(dialogScope.findByText("Japan")).resolves.toBeVisible();
    await expect(
      dialogScope.findByText(/famous for its canals, tulips and windmills/),
    ).resolves.toBeVisible();

    // Narrowing the nested facet mode's own Continent facet down to Asia re-applies the filter shape
    // (instancesMatchingFilterShape) to the modal's own results list.
    await userEvent.click(await dialogScope.findByLabelText("Asia"));

    await waitFor(() => {
      expect(dialogScope.queryByText("Netherlands")).toBeNull();
      expect(dialogScope.queryByText("Germany")).toBeNull();
    });
    await expect(dialogScope.findByText("Japan")).resolves.toBeVisible();
    await expect(
      dialogScope.findByText(/ancient temples with cutting-edge technology/),
    ).resolves.toBeVisible();

    // Picking the narrowed-down result applies it and closes the modal, same as picking an
    // ordinary inline search result would.
    await userEvent.click(dialogScope.getByText("Japan"));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await expect(canvas.findByText("Japan")).resolves.toBeVisible();
  },
};

// Environment.enableFacetSearchForAutocomplete + enableCreateInPlace: the facet-search modal
// replaces the inline dropdown, so it has to carry that dropdown's "Create new…" row too - the
// draft's own "New item" modal opens on top of it, and Done closes both, adopting the new value.
export const shuiAutoCompleteEditorFacetSearchCreate: Story = {
  name: "Facet search modal with create in place (Environment.enableCreateInPlace)",
  args: {
    ...argsByTestFile("10.1.1 shui-auto-complete-editor-facet-search.ttl", import.meta.url),
    enableFacetSearchForAutocomplete: true,
    enableCreateInPlace: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
    const facetDialog = await canvas.findByRole("dialog");
    const facetScope = within(facetDialog);
    await expect(facetScope.findByText("Netherlands")).resolves.toBeVisible();

    await userEvent.click(await facetScope.findByText("Create new…"));

    const createDialog = await waitFor(() => {
      const dialog = canvas
        .getAllByRole("dialog")
        .find((element) => within(element).queryByText("New item"));
      if (!dialog) throw new Error('Could not find the "New item" dialog');
      return dialog;
    });
    const createScope = within(createDialog);

    // countryShape's LabelRole property ("Search") is its first field. TextFieldEditor only
    // commits on blur (see useDeferredInput), hence the trailing tab.
    await userEvent.type((await createScope.findAllByRole("textbox"))[0]!, "Atlantis");
    await userEvent.tab();

    await userEvent.click(createScope.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await expect(canvas.findByText("Atlantis")).resolves.toBeVisible();
  },
};

// A st:suggestedValues bundle (an item with an rdf:value list): one row before the single
// suggestions that adds every one of its values at once.
export const shuiAutoCompleteEditorSuggestedValuesBundle: Story = {
  name: "Suggested bundle adds all its values (st:suggestedValues)",
  args: argsByTestFile(
    "10.1.1 shui-auto-complete-editor-suggested-values-bundle.ttl",
    import.meta.url,
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editButton = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLButtonElement>(
        ".st-autocomplete .st-edit-button",
      );
      if (!element) throw new Error("Could not find the AutoCompleteEditor search button");
      return element;
    });
    await userEvent.click(editButton);

    const listbox = await canvas.findByRole("listbox");
    await waitFor(() => {
      const labels = within(listbox)
        .getAllByRole("option")
        .filter((option) => !option.classList.contains("st-autocomplete__result--create"))
        // Without the bidi marks Fluent isolates the number with.
        .map((option) => option.textContent?.replace(/[\u2068\u2069]/g, "").trim());
      expect(labels).toEqual(["Benelux3 values", "Germany"]);
    });

    await userEvent.click(within(listbox).getByText("Benelux"));
    await expect(canvas.findByText("Netherlands")).resolves.toBeVisible();
    await expect(canvas.findByText("Belgium")).resolves.toBeVisible();
    await expect(canvas.findByText("Luxembourg")).resolves.toBeVisible();
  },
};
