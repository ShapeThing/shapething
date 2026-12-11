import type { StoryObj } from "@storybook/react-vite";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:isoCountryCodes limits st:AddressEditor's address search to the given countries, as ISO
// 3166-1 alpha-2 codes such as "nl". May be repeated.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:isoCountryCodes",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stIsoCountryCodes: Story = {
  name: "The address search is limited to the given countries",
  args: argsByTestFile("st-iso-country-codes.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The address search (Nominatim) answers from here rather than from the network, and every
    // search it is asked is kept, to see which countries it was limited to.
    const searches: URL[] = [];
    const realFetch = window.fetch.bind(window);
    spyOn(window, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("https://nominatim.openstreetmap.org/search?")) {
        searches.push(new URL(url));
        const address = { road: "Kerkstraat", house_number: "8", city: "Molenveld" };
        return Promise.resolve(new Response(JSON.stringify([{ place_id: 1, address }])));
      }
      return realFetch(input, init);
    });

    const search = async (index: number) => {
      const edit = (await canvas.findAllByRole("button", { name: "Edit" }, { timeout: 5000 }))[
        index
      ];
      await userEvent.click(edit);
      await userEvent.type(await canvas.findByRole("combobox"), "Kerkstraat");
      const listbox = await canvas.findByRole("listbox");
      await expect(within(listbox).findByText(/Molenveld/)).resolves.toBeVisible();
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(canvas.queryByRole("combobox")).toBeNull());
      return searches.at(-1)?.searchParams.get("countrycodes");
    };

    await expect(search(0)).resolves.toBe("nl,be");
    await expect(search(1)).resolves.toBeNull();
  },
};
