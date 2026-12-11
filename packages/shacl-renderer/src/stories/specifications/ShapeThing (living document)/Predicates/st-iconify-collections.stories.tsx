import type { StoryObj } from "@storybook/react-vite";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:iconifyCollections limits st:IconifyEditor's icon search to the given Iconify icon sets, for
// example "mdi". May be repeated.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:iconifyCollections",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stIconifyCollections: Story = {
  name: "The search only offers icons of the given set",
  args: argsByTestFile("st-iconify-collections.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The Iconify search answers from here rather than from the network: icons of three sets. The
    // icons' own drawings are still loaded from Iconify, but nothing below depends on them.
    const realFetch = window.fetch.bind(window);
    spyOn(window, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("https://api.iconify.design/search?")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ icons: ["mdi:cat", "tabler:cat", "mdi:cat-outline", "ph:cat"] }),
          ),
        );
      }
      return realFetch(input, init);
    });

    const resultsFor = async (index: number) => {
      const edit = (await canvas.findAllByRole("button", { name: "Edit" }, { timeout: 5000 }))[
        index
      ];
      await userEvent.click(edit);
      await userEvent.type(await canvas.findByRole("combobox"), "cat");
      const listbox = await canvas.findByRole("listbox");
      let titles: (string | null)[] = [];
      await waitFor(() => {
        titles = within(listbox)
          .getAllByRole("option")
          .map((option) => option.getAttribute("title"));
      });
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(canvas.queryByRole("combobox")).toBeNull());
      return titles;
    };

    await expect(resultsFor(0)).resolves.toEqual(["mdi:cat", "mdi:cat-outline"]);
    await expect(resultsFor(1)).resolves.toEqual([
      "mdi:cat",
      "tabler:cat",
      "mdi:cat-outline",
      "ph:cat",
    ]);
  },
};
