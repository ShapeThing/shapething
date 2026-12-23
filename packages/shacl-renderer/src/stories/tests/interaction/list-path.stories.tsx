import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { SubmitResult } from "@/environment.ts";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { ex, st } from "@/helpers/namespaces.ts";
import { getRdfList } from "@/helpers/rdfList.ts";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";

type Story = StoryObj<ShaclRendererProps>;

let submitResult: SubmitResult | undefined;

// SHACL 1.0's way to describe the members of an rdf:List, `( ex:authors [ sh:zeroOrMorePath
// rdf:rest ] rdf:first )`, renders as the same list a sh:memberShape property does.
export default {
  title: "Tests/Interaction/SHACL 1.0 list path",
  component: ShaclRenderer,
  args: {
    ...argsByTestFile("list-path.ttl", import.meta.url),
    onSubmit: (result: SubmitResult) => {
      submitResult = result;
    },
  },
};

const field = (canvasElement: HTMLElement, label: string) =>
  [...canvasElement.querySelectorAll<HTMLElement>(".st-form-element")].find((element) =>
    element.querySelector(".st-form-element__label")?.textContent?.trim().startsWith(label),
  );
const items = (canvasElement: HTMLElement, label: string) => [
  ...(field(canvasElement, label)?.querySelectorAll<HTMLElement>(".st-member-shape-list__item") ??
    []),
];

export const editList: Story = {
  name: "Edits as a list, keeping order and duplicates",
  play: async ({ canvasElement }) => {
    submitResult = undefined;
    const canvas = within(canvasElement);
    await waitFor(() => {
      const inputs = items(canvasElement, "Authors").map((item) => item.querySelector("input"));
      expect(inputs.map((input) => input?.value)).toEqual(["Ada", "Bo", "Ada"]);
    });
    expect(items(canvasElement, "Chapters")).toHaveLength(2);
    expect(canvas.getByDisplayValue("Coming home")).toBeInTheDocument();

    // sh:minLength 3 is about the member "Bo", so its message shows at that member only.
    await userEvent.click(canvas.getByRole("button", { name: /save|submit|update|create/i }));
    await waitFor(() => {
      const messages = items(canvasElement, "Authors").map(
        (item) => item.querySelectorAll(".st-validation-message").length,
      );
      expect(messages).toEqual([0, 1, 0]);
    });

    const second = items(canvasElement, "Authors")[1].querySelector("input")!;
    await userEvent.type(second, "ris");
    await userEvent.tab();
    await userEvent.click(
      within(items(canvasElement, "Authors")[0]).getByRole("button", { name: "Remove item" }),
    );
    await waitFor(() => expect(items(canvasElement, "Authors")).toHaveLength(2));

    await userEvent.click(canvas.getByRole("button", { name: /save|submit|update|create/i }));
    await waitFor(() => expect(submitResult).toBeDefined());
    const { dataGraph, focusNode } = submitResult!;
    const [head] = dataGraph.getQuads(focusNode, ex("authors"));
    expect(getRdfList(head.object, dataGraph).map((term) => term.value)).toEqual(["Boris", "Ada"]);
    // The derived member shapes stay out of the data.
    expect(dataGraph.getQuads(null, st("memberShape"))).toHaveLength(0);
  },
};

export const viewList: Story = {
  name: "Views as a list, keeping order and duplicates",
  args: { mode: "view" },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(items(canvasElement, "Authors").map((item) => item.textContent?.trim())).toEqual([
        "Ada",
        "Bo",
        "Ada",
      ]),
    );
    expect(items(canvasElement, "Chapters")).toHaveLength(2);
  },
};
