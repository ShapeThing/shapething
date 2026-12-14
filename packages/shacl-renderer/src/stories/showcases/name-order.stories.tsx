import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { testingEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Showcases/Name order",
  component: ShaclRenderer,
  args: testingEnvironment,
};

// The form's field labels in the order they are rendered - not the header's own (the interface
// language switcher), and without the required-field asterisk.
function fieldLabels(canvasElement: HTMLElement): string[] {
  const header = canvasElement.querySelector(".st-header");
  return Array.from(canvasElement.querySelectorAll<HTMLElement>(".st-form-element__label"))
    .filter((label) => !header?.contains(label))
    .map((label) => (label.textContent ?? "").replace(/\*$/, "").trim());
}

// sh:deactivated with a node expression: two ordering shapes, each deactivated depending on the
// interface language through st:prefersLanguageIn (see name-order.ttl). In English the given name
// comes first; switch the interface language to 日本語 and the family name moves to the top.
export const givenNameFirst: Story = {
  name: "Given name first (English)",
  args: {
    ...argsByTestFile("name-order.ttl", import.meta.url),
    interfaceLanguage: "en",
  },
  play: async ({ canvasElement }) => {
    // "en" is shown as the shipped "en-GB" locale, English.
    await waitFor(() =>
      expect(
        canvasElement.querySelector(".st-interface-language-switcher .st-listbox__trigger"),
      ).toHaveTextContent("English"),
    );
    await waitFor(() =>
      expect(fieldLabels(canvasElement).slice(0, 3)).toEqual([
        "Given name",
        "Family name",
        "Email",
      ]),
    );
  },
};

export const familyNameFirst: Story = {
  name: "Family name first (日本語)",
  args: {
    ...argsByTestFile("name-order.ttl", import.meta.url),
    interfaceLanguage: "ja",
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(fieldLabels(canvasElement).slice(0, 3)).toEqual(["姓", "名", "メール"]),
    );
  },
};

// The same shapes, switched live: picking another interface language re-evaluates the
// sh:deactivated expressions and the fields reorder in place.
export const switchingInterfaceLanguage: Story = {
  name: "Switching the interface language reorders the fields",
  args: {
    ...argsByTestFile("name-order.ttl", import.meta.url),
    interfaceLanguage: "en",
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(fieldLabels(canvasElement).slice(0, 2)).toEqual(["Given name", "Family name"]),
    );
    const trigger = canvasElement.querySelector<HTMLElement>(
      ".st-interface-language-switcher .st-listbox__trigger",
    );
    if (!trigger) throw new Error("Could not find the interface language switcher");
    await userEvent.click(trigger);
    const option = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLElement>(
        `.st-interface-language-switcher [data-value="ja"]`,
      );
      if (!element) throw new Error(`Could not find interface language option "ja"`);
      return element;
    });
    await userEvent.click(option);
    await waitFor(() => expect(fieldLabels(canvasElement).slice(0, 2)).toEqual(["姓", "名"]));
  },
};
