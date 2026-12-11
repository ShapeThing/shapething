import type { StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, spyOn, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { argsByTestFile } from "@/helpers/argsByTestFile.ts";
import { minimalEnvironment } from "@/environment.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:uploadUrl is the endpoint st:FileUploadEditor posts uploaded files to, as multipart form data
// in the field "files". It must respond with a JSON array of URLs, which become the property's
// values.
export default {
  title: "Specifications/ShapeThing (living document)/Predicates/st:uploadUrl",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

export const stUploadUrl: Story = {
  name: "A selected file is posted to the upload URL, and its URL becomes a value",
  args: argsByTestFile("st-upload-url.ttl", import.meta.url),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The upload endpoint answers from here rather than from a server.
    const fetchMock = spyOn(window, "fetch").mockResolvedValue(
      new Response(JSON.stringify(["/files/kiln-open-day.png"]), { status: 200 }),
    );

    const input = await waitFor(() => {
      const element = canvasElement.querySelector<HTMLInputElement>(
        ".st-file-upload-editor__dropzone input[type='file']",
      );
      if (!element) throw new Error("Could not find the file input");
      return element;
    });
    // Only the photos have an upload URL: the logo says so instead of offering a dropzone.
    expect(canvasElement.querySelectorAll(".st-file-upload-editor__dropzone")).toHaveLength(1);
    await expect(canvas.findByRole("alert")).resolves.toHaveTextContent(
      "Missing st:uploadUrl on the property shape",
    );

    const file = new File(["binary content"], "kiln-open-day.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/uploads");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    expect(((init?.body as FormData | undefined)?.get("files") as File | null)?.name).toBe(
      "kiln-open-day.png",
    );
    await expect(canvas.findByText("kiln-open-day.png")).resolves.toBeVisible();
  },
};
