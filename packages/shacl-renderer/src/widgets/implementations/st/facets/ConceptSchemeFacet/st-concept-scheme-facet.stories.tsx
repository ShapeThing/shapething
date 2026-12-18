import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";
import { ex, st } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import type { SubmitResult } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Specifications/ShapeThing (living document)/Facets/st:ConceptSchemeFacet",
  component: ShaclRenderer,
  args: { ...minimalEnvironment, mode: "facet" },
};

// Facet mode calls the very same onSubmit callback edit mode uses (see modes/facet/index.tsx) -
// in "live" mode (the default), it fires a fresh SubmitResult snapshot on every debounced change.
let submitResult: SubmitResult | undefined;
const onSubmit = (result: SubmitResult) => {
  submitResult = result;
};

const listValues = () => {
  const listHead = submitResult?.dataGraph.getQuads(null, st("schemeIn"))[0]?.object;
  return listHead && submitResult ? getRdfList(listHead, submitResult.dataGraph) : [];
};

const separators = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll(".st-concept-scheme-facet__separator")].map(
    (node) => node.textContent,
  );

export const stConceptSchemeFacet: Story = {
  name: "Concept schemes - a hierarchy derived from their concepts' broadMatch/narrowMatch, as a chips+search combobox",
  args: { ...argsByTestFile("st-concept-scheme-facet.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    const searchInput = await canvas.findByPlaceholderText("Search…");

    // The tree only renders once the field is opened - General Technology with Data Science nested
    // under it (linked through ex:tech_ai skos:narrowMatch ex:ds_machine_learning), plus the
    // standalone Business scheme.
    expect(canvas.queryByLabelText("Data Science")).toBeNull();
    await userEvent.click(searchInput);

    const dataScience = (await canvas.findByLabelText("Data Science")) as HTMLInputElement;
    expect(dataScience.checked).toBe(false);
    await canvas.findByLabelText("Business");

    await userEvent.click(dataScience);
    await waitFor(() => expect(dataScience.checked).toBe(true));
    await waitFor(() =>
      expect(listValues().map((term) => term.value)).toEqual([ex("DataScienceScheme").value]),
    );

    // Picking a second, unrelated scheme keeps the first checked and shows the picks as a set - a
    // comma between them, not a trail.
    const business = (await canvas.findByLabelText("Business")) as HTMLInputElement;
    await userEvent.click(business);
    await waitFor(() => expect(business.checked).toBe(true));
    await waitFor(() => expect(separators(canvasElement)).toEqual([","]));
    await waitFor(() =>
      expect(
        listValues()
          .map((term) => term.value)
          .sort(),
      ).toEqual([ex("DataScienceScheme").value, ex("BusinessScheme").value].sort()),
    );

    // Unchecking removes just that one value, both in the DOM and in the generated shape.
    await userEvent.click(dataScience);
    await waitFor(() => expect(dataScience.checked).toBe(false));
    await waitFor(() => expect(separators(canvasElement)).toEqual([]));
    await waitFor(() =>
      expect(listValues().map((term) => term.value)).toEqual([ex("BusinessScheme").value]),
    );
  },
};

// A pick and one of its own descendants read as one chain, so the two chips are joined with a
// trail arrow rather than a comma - the same picks reordered by the hierarchy, broad to narrow.
export const stConceptSchemeFacetShowsTrailForHierarchy: Story = {
  name: "A scheme and a narrower one show as a trail, not a comma-set",
  args: { ...argsByTestFile("st-concept-scheme-facet.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    const searchInput = await canvas.findByPlaceholderText("Search…");
    await userEvent.click(searchInput);

    await userEvent.click((await canvas.findByLabelText("Data Science")) as HTMLInputElement);
    await userEvent.click((await canvas.findByLabelText("General Technology")) as HTMLInputElement);

    await waitFor(() => expect(separators(canvasElement)).toEqual(["›"]));
  },
};

// Environment.enableFacetOptionCounts rolls a scheme's own count up through the derived hierarchy:
// Compilers is tagged General Technology directly and Knowledge Graph/Neural Networks sit in the
// narrower Data Science scheme, so General Technology shows "3", not just its own direct match.
export const stConceptSchemeFacetShowsRolledUpCounts: Story = {
  name: "shows a rolled-up count per scheme, including every narrower scheme",
  args: {
    ...argsByTestFile("st-concept-scheme-facet.ttl", import.meta.url),
    enableFacetOptionCounts: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const searchInput = await canvas.findByPlaceholderText("Search…");
    await userEvent.click(searchInput);

    await canvas.findByLabelText("General Technology 3");
    await canvas.findByLabelText("Data Science 2");
    await canvas.findByLabelText("Business 1");
  },
};

// Picking a broader scheme narrows sibling facets by the narrower schemes too (st:schemeIn - see
// facets/filterShape.ts's syncSchemeInSparqlConstraint and facets/compileFilter.ts): Knowledge
// Graph/Neural Networks are tagged Data Science, a scheme narrower than General Technology, not
// General Technology itself - selecting General Technology must still match them alongside
// Compilers (tagged General Technology directly).
export const stConceptSchemeFacetMatchesNarrowerSchemes: Story = {
  name: "Picking a scheme also matches concepts in its narrower schemes",
  args: {
    ...argsByTestFile("st-concept-scheme-facet.ttl", import.meta.url),
    enableFacetOptionCounts: true,
    onSubmit,
  },
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    const searchInput = await canvas.findByPlaceholderText("Search…");
    await userEvent.click(searchInput);

    const general = (await canvas.findByLabelText("General Technology 3")) as HTMLInputElement;
    await userEvent.click(general);
    await waitFor(() => expect(general.checked).toBe(true));

    // The picked value is written as the scheme alone; the narrower schemes are matched by the
    // generated query's own property path, not by extra list members.
    await waitFor(() =>
      expect(listValues().map((term) => term.value)).toEqual([ex("TechScheme").value]),
    );
  },
};

// Environment.enableFacetSingleOptionHiding: a facet whose only option every instance already has
// can't narrow anything, so it isn't shown at all.
export const stConceptSchemeFacetHidesSingleOption: Story = {
  name: "a facet with a single option is hidden when enableFacetSingleOptionHiding is on",
  args: {
    ...argsByTestFile("st-concept-scheme-facet-single-option.ttl", import.meta.url),
    enableFacetSingleOptionHiding: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The facet renders (with its own value query) before it reports its one option and hides
    // itself - wait for that rather than checking once.
    await waitFor(() => expect(canvas.queryByText("Concept schemes")).toBeNull());
    expect(canvas.queryByPlaceholderText("Search…")).toBeNull();
  },
};

// The same data with the flag off: the single-option facet stays (the flag is what hides it).
export const stConceptSchemeFacetKeepsSingleOptionByDefault: Story = {
  name: "without the flag, a single-option facet still shows",
  args: argsByTestFile("st-concept-scheme-facet-single-option.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Concept schemes");
  },
};
