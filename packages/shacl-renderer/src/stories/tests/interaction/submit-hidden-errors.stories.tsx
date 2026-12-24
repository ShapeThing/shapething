import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import type { SubmitResult } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// Widgets load on first use, which takes a while on a busy machine.
const patient = { timeout: 4000 };

// A submit is refused for an error anywhere in the form, also in a field that can't be seen: in
// another tab, a collapsed group or a drawer. The form then has to show where it is.
export default {
  title: "Tests/Interaction/Submit shows hidden errors",
  component: ShaclRenderer,
};

let submitted: SubmitResult[] = [];
const onSubmit = (result: SubmitResult) => {
  submitted.push(result);
};

const submit = async (root: HTMLElement) => {
  submitted = [];
  await userEvent.click(await within(root).findByRole("button", { name: "Update" }, patient));
};

// A required field has a mark after its name.
const field = (root: HTMLElement, name: string) =>
  within(root).findByRole("textbox", { name: new RegExp(`^${name}`) }, patient);

// Looked up anew on each try: opening a tab renders its fields again.
const expectFocusOn = (root: HTMLElement, name: string) =>
  waitFor(
    () => expect(within(root).getByRole("textbox", { name: new RegExp(`^${name}`) })).toHaveFocus(),
    patient,
  );

const playTabs: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await field(canvasElement, "Name");
  await waitFor(() => {
    const marked = canvas
      .getAllByRole("tab")
      .filter((tab) => within(tab).queryByRole("img", { name: "Has errors" }));
    expect(marked.map((tab) => tab.textContent)).toEqual(["Address", "Contact"]);
  }, patient);

  // None of the errors is in the open tab: the first tab with one opens, on the field.
  await submit(canvasElement);
  await expectFocusOn(canvasElement, "Street");
  expect(submitted).toHaveLength(0);

  // The arrows go through the tabs in their order, around both ways.
  await userEvent.click(canvas.getByRole("button", { name: "Next error" }));
  await expectFocusOn(canvasElement, "Email");
  await userEvent.click(canvas.getByRole("button", { name: "Next error" }));
  await expectFocusOn(canvasElement, "Street");
  await userEvent.click(canvas.getByRole("button", { name: "Previous error" }));
  await expectFocusOn(canvasElement, "Email");

  await userEvent.type(await field(canvasElement, "Email"), "ada@example.org");
  await submit(canvasElement);
  await userEvent.type(await field(canvasElement, "Street"), "Mill Lane 1");
  await submit(canvasElement);
  await waitFor(() => expect(submitted).toHaveLength(1), patient);
  expect(canvas.queryByRole("img", { name: "Has errors" })).not.toBeInTheDocument();
};

export const verticalTabs: Story = {
  name: "Errors in other vertical tabs",
  args: { ...argsByTestFile("submit-hidden-errors.vertical.ttl", import.meta.url), onSubmit },
  play: playTabs,
};

export const horizontalTabs: Story = {
  name: "Errors in other tabs",
  args: { ...argsByTestFile("submit-hidden-errors.horizontal.ttl", import.meta.url), onSubmit },
  play: playTabs,
};

export const collapsedGroup: Story = {
  name: "An error in a collapsed group",
  args: { ...argsByTestFile("submit-hidden-errors.collapsed.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    await field(canvasElement, "Name");
    const group = canvasElement.querySelector<HTMLDetailsElement>("details:not([open])");
    expect(group).not.toBeNull();

    await submit(canvasElement);
    await waitFor(() => expect(group).toHaveAttribute("open"), patient);
    await expectFocusOn(canvasElement, "Street");
    expect(submitted).toHaveLength(0);
  },
};

export const drawer: Story = {
  name: "A required field in a drawer",
  args: { ...argsByTestFile("submit-hidden-errors.drawer.ttl", import.meta.url), onSubmit },
  play: async ({ canvasElement }) => {
    const street = await field(canvasElement, "Street");
    // An optional one without a value stays in the drawer.
    expect(within(canvasElement).queryByRole("textbox", { name: /^Note/ })).not.toBeInTheDocument();

    await userEvent.type(street, "Mill Lane 1");
    await submit(canvasElement);
    await waitFor(() => expect(submitted).toHaveLength(1), patient);
  },
};
