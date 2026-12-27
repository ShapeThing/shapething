import type { StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalPresence from "@/outputs/render/components/Modal/ModalPresence.tsx";
import InterfaceLanguageProvider from "@/outputs/render/contexts/InterfaceLanguageProvider.tsx";
import L10nProvider from "@/outputs/render/contexts/L10nProvider.tsx";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { minimalEnvironment } from "@/environment.ts";

export default {
  title: "Tests/Interaction/Modal presence",
  component: ShaclRenderer,
  args: minimalEnvironment,
};

const queryClient = new QueryClient();

function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <InterfaceLanguageProvider interfaceLanguage="en">
        <L10nProvider interfaceLocales={{}}>{children}</L10nProvider>
      </InterfaceLanguageProvider>
    </QueryClientProvider>
  );
}

function Host() {
  const [draft, setDraft] = useState<string>();
  const [saved, setSaved] = useState(0);
  return (
    <>
      {/* Also where animations are off, as in the test run. */}
      <style>{`.st-modal.slow { --st-modal-transition: 0.3s linear; }`}</style>
      <button type="button" onClick={() => setDraft("Soup")}>
        Open
      </button>
      <output>{saved}</output>
      <ModalPresence>
        {draft && (
          <Modal open className="slow" title={draft} onClose={() => setDraft(undefined)}>
            <button
              type="button"
              onClick={() => {
                setSaved((count) => count + 1);
                setDraft(undefined);
              }}
            >
              Save
            </button>
          </Modal>
        )}
      </ModalPresence>
    </>
  );
}

export const leaving: StoryObj<ShaclRendererProps> = {
  name: "A modal stays as it was until it has faded out, and can't be used meanwhile",
  decorators: [
    () => (
      <Providers>
        <Host />
      </Providers>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = () => canvasElement.querySelector<HTMLDialogElement>("dialog");
    for (const count of [1, 2]) {
      await userEvent.click(await canvas.findByRole("button", { name: "Open" }));
      await waitFor(() => expect(getComputedStyle(dialog()!).opacity).toBe("1"));
      await userEvent.click(canvas.getByRole("button", { name: "Save" }));
      // Saved right away, while the modal is on its way out with what was in it.
      expect(canvas.getByRole("status", { hidden: true })).toHaveTextContent(String(count));
      expect(dialog()).not.toBeNull();
      expect(dialog()!.inert).toBe(true);
      expect(dialog()).toHaveTextContent("Soup");
      await waitFor(() => expect(dialog()).toBeNull());
    }
  },
};

function ToggledHost() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <style>{`.st-modal.slow { --st-modal-transition: 0.3s linear; }`}</style>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <output>{open ? "open" : "closed"}</output>
      <Modal open={open} className="slow" title="Soup" onClose={() => setOpen(false)}>
        Soup
      </Modal>
    </>
  );
}

export const closedByTheBrowser: StoryObj<ShaclRendererProps> = {
  name: "A modal the browser closes while it fades out can be opened again",
  decorators: [
    () => (
      <Providers>
        <ToggledHost />
      </Providers>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = () => canvasElement.querySelector<HTMLDialogElement>("dialog")!;
    for (let i = 0; i < 2; i++) {
      await userEvent.click(await canvas.findByRole("button", { name: "Open" }));
      await waitFor(() => expect(getComputedStyle(dialog()).opacity).toBe("1"));
      await userEvent.click(within(dialog()).getByRole("button"));
      await waitFor(() => expect(dialog().inert).toBe(true));
      // As a second Escape does.
      dialog().close();
      await waitFor(() => expect(dialog().inert).toBe(false));
      expect(dialog().open).toBe(false);
      expect(canvas.getByRole("status")).toHaveTextContent("closed");
    }
  },
};
