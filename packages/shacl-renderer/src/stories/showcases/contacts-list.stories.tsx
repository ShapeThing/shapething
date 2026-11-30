import type { StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile, fixtureUrl } from "@/helpers/argsByTestFile.ts";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// List mode over a made-up address book (contacts-list.ttl): every contact an item, shown with the
// teaser shape the list is given (nodeShapes) and sorted by its st:orderBy. An item opens into what
// the embedder renders for it - here the contact in a shape of its own - with the embedder's actions
// at the end of its row.
export default {
  title: "Showcases/Contacts list",
  component: ShaclRenderer,
};

const args = {
  ...argsByTestFile("contacts-list.ttl", import.meta.url),
  mode: "list",
} as ShaclRendererProps;

const rows = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll<HTMLElement>(".st-list__teaser")].map((row) =>
    // As laid out: each value a box of its own.
    row.innerText.replace(/\s+/g, " ").trim(),
  );

export const contactsList: Story = {
  name: "An address book as a list, in a teaser shape",
  args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Clara", {}, { timeout: 5000 });
    // By last name as written ("de Vries" under d), then by first name; without a last name last.
    // Every row the teaser's values side by side, without labels.
    await waitFor(() =>
      expect(rows(canvasElement)).toEqual([
        "Anna Bakker family football",
        "Cor Bakker family",
        "Clara de Vries book club work",
        "Bram Jansen friends",
        "Dewi",
      ]),
    );
    // The photo the teaser shows.
    const clara = canvasElement.querySelector('[data-resource="http://example.org/clara"]')!;
    const photo = await waitFor(() => {
      const image = clara.querySelector("img");
      expect(image).not.toBeNull();
      return image!;
    });
    expect(photo.getAttribute("src")).toContain("birthday-calendar-clara.svg");
    // Items don't open without renderOpenListItem.
    expect(canvasElement.querySelector(".st-list__open")).toBeNull();
  },
};

const fullShape = factory.namedNode(fixtureUrl("contacts-list.ttl#full", import.meta.url).href);

function Opening(props: ShaclRendererProps) {
  const [open, setOpen] = useState<string>();
  return (
    <ShaclRenderer
      {...props}
      openListItem={open}
      onOpenListItemChange={setOpen}
      renderListItemActions={(resource) => (
        <button type="button" className="st-button">
          Edit {resource.value.split("/").pop()}
        </button>
      )}
      renderOpenListItem={(resource) => (
        <>
          <ShaclRenderer
            mode="view"
            shapesGraph={props.shapesGraph}
            dataGraph={props.dataGraph}
            nodeShapes={[fullShape]}
            focusNode={resource as typeof fullShape}
          />
        </>
      )}
    />
  );
}

export const opening: Story = {
  name: "An item opens into the embedder's own: the contact in its full shape",
  args,
  render: (storyArgs) => <Opening {...storyArgs} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bram = await canvas.findByRole("button", { name: /Bram Jansen/ }, { timeout: 5000 });
    expect(bram).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(bram);
    expect(bram).toHaveAttribute("aria-expanded", "true");
    // The actions in the open row itself, and only there.
    const edit = await canvas.findByRole("button", { name: "Edit bram" });
    expect(edit).toBeVisible();
    expect(edit.closest(".st-list__row")).toBe(bram.closest(".st-list__row"));
    expect(canvas.getAllByRole("button", { name: /^Edit / })).toHaveLength(1);
    expect(await canvas.findByText("bram@example.org", {}, { timeout: 5000 })).toBeVisible();
    expect(canvas.getByText("Last name")).toBeVisible();
    // Again closes it.
    await userEvent.click(bram);
    await waitFor(() => expect(canvas.queryByText("bram@example.org")).toBeNull());
  },
};

function Picking(props: ShaclRendererProps) {
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  return (
    <>
      <ShaclRenderer {...props} listSelection={selection} onListSelectionChange={setSelection} />
      <output>{[...selection].sort().join(" ")}</output>
    </>
  );
}

export const picking: Story = {
  name: "Picking contacts: a shift-click picks every one between",
  args,
  render: (storyArgs) => <Picking {...storyArgs} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const user = userEvent.setup();
    const anna = await canvas.findByRole("checkbox", { name: /Anna Bakker/ }, { timeout: 5000 });
    await user.click(anna);
    await user.keyboard("{Shift>}");
    await user.click(canvas.getByRole("checkbox", { name: /Clara de Vries/ }));
    await user.keyboard("{/Shift}");
    // Anna, Cor and Clara: the ones from Anna down to Clara, not Bram below them.
    await waitFor(() =>
      expect(canvasElement.querySelector("output")?.textContent).toBe(
        "http://example.org/anna http://example.org/clara http://example.org/cor",
      ),
    );
  },
};
