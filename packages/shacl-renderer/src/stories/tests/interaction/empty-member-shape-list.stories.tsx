import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Tests/Interaction/Empty member shape list",
  component: ShaclRenderer,
  args: argsByTestFile("empty-member-shape-list.ttl", import.meta.url),
};

const list = (canvasElement: HTMLElement, label: string) => {
  const formElement = [...canvasElement.querySelectorAll<HTMLElement>(".st-form-element")].find(
    (element) => element.querySelector(".st-form-element__label")?.textContent?.trim() === label,
  );
  return formElement?.querySelector<HTMLElement>(".st-member-shape-list") ?? null;
};
const addButton = (listElement: HTMLElement) =>
  listElement.querySelector<HTMLButtonElement>(":scope > .st-member-shape-list__add")!;

// An rdf:List with no items yet starts with one empty item to fill in, like an ordinary property's
// empty widget - its "Add item" stays disabled until that item has a value.
export const emptyListShowsPlaceholder: Story = {
  name: "An empty list starts with one empty item",
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      const servings = list(canvasElement, "Servings");
      expect(servings?.querySelectorAll(".st-member-shape-list__item")).toHaveLength(1);
      expect(servings?.querySelector("input")).not.toBeNull();
      expect(addButton(servings!)).toBeDisabled();
    });
    await waitFor(() => {
      const steps = list(canvasElement, "Steps");
      expect(steps?.querySelectorAll(".st-member-shape-list__item")).toHaveLength(1);
      expect(within(steps!).getByRole("textbox", { name: /Instruction/ })).toBeInTheDocument();
    });
  },
};

// Typing into the empty item makes it the list's first item - for a plain value (via setTerm) and
// for a nested form (DetailsEditor, which only writes the item's own triples).
export const fillingPlaceholderAddsItem: Story = {
  name: "Filling the empty item makes it the first item",
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(list(canvasElement, "Servings")?.querySelector("input")).not.toBeNull(),
    );

    const servings = list(canvasElement, "Servings")!;
    await userEvent.type(servings.querySelector("input")!, "4");
    await userEvent.tab();
    await waitFor(() => expect(addButton(list(canvasElement, "Servings")!)).toBeEnabled());

    const instruction = await canvas.findByRole("textbox", { name: /Instruction/ });
    await userEvent.type(instruction, "Mix the batter");
    await userEvent.tab();
    await waitFor(() => expect(addButton(list(canvasElement, "Steps")!)).toBeEnabled());
    expect(canvas.getByDisplayValue("Mix the batter")).toBeInTheDocument();
  },
};
