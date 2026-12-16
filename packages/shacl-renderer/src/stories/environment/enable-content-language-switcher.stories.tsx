import { useState } from "react";
import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";
import type { BCP47 } from "@/types/BCP47.ts";

type Story = StoryObj<ShaclRendererProps>;

// Environment.enableContentLanguageSwitcher: false hides the form's own content language switcher
// (languageMode "switcher") for an app that picks the language itself and passes contentLanguage
// in. The form still shows one translation at a time, and follows a new contentLanguage live,
// keeping its edits (contentLanguage and languageMode are live props, see environmentProps.ts).
export default {
  title: "Environment/enableContentLanguageSwitcher",
  component: ShaclRenderer,
};

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Person ;
    sh:property [ sh:name "Nickname"@en ; sh:path schema:name ; sh:datatype rdf:langString ] ;
    sh:property [ sh:name "Birth place"@en ; sh:path schema:birthPlace ; sh:datatype xsd:string ] .
`;
const dataGraph = `
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:data a schema:Person ;
    schema:name "Redhead"@en, "Roodharige"@nl ;
    schema:birthPlace "Leeuwarden" .
`;

const baseArgs = {
  shapesGraph,
  dataGraph,
  nodeShapes: [factory.namedNode("http://example.org/shape")],
  focusNode: factory.namedNode("http://example.org/data"),
};

export const hidden: Story = {
  name: "false: no switcher, still one translation at a time",
  args: {
    ...baseArgs,
    languageMode: "switcher",
    contentLanguage: "nl-NL",
    enableContentLanguageSwitcher: false,
  } as ShaclRendererProps,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByDisplayValue("Roodharige", {}, { timeout: 5000 });
    expect(canvas.queryByDisplayValue("Redhead")).toBeNull();
    expect(canvasElement.querySelector(".st-content-language-switcher")).toBeNull();
  },
};

// The app's own picker: a language, or every translation side by side.
function Harness() {
  const [language, setLanguage] = useState<BCP47 | "all">("en-GB");
  return (
    <>
      <select
        aria-label="App language"
        value={language}
        onChange={(event) => setLanguage(event.target.value as BCP47 | "all")}
      >
        <option value="en-GB">English</option>
        <option value="nl-NL">Dutch</option>
        <option value="all">All languages</option>
      </select>
      <ShaclRenderer
        {...baseArgs}
        enableContentLanguageSwitcher={false}
        languageMode={language === "all" ? "individual" : "switcher"}
        contentLanguage={language === "all" ? "en-GB" : language}
      />
    </>
  );
}

export const appPicksTheLanguage: Story = {
  name: "An app-wide picker switches the shown translation live, keeping edits",
  render: () => <Harness />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByDisplayValue("Redhead", {}, { timeout: 5000 });

    // An edit in a field that has no language, so it shows in every language.
    const place = canvas.getByDisplayValue("Leeuwarden");
    await userEvent.clear(place);
    await userEvent.type(place, "Sneek");
    await userEvent.tab();

    const picker = canvas.getByLabelText("App language");
    await userEvent.selectOptions(picker, "nl-NL");
    await canvas.findByDisplayValue("Roodharige", {}, { timeout: 5000 });
    expect(canvas.queryByDisplayValue("Redhead")).toBeNull();
    expect(canvas.getByDisplayValue("Sneek")).toBeTruthy();

    await userEvent.selectOptions(picker, "all");
    await waitFor(() => {
      expect(canvas.queryByDisplayValue("Redhead")).not.toBeNull();
      expect(canvas.queryByDisplayValue("Roodharige")).not.toBeNull();
    });
    expect(canvas.getByDisplayValue("Sneek")).toBeTruthy();
    expect(canvasElement.querySelector(".st-content-language-switcher")).toBeNull();
  },
};
