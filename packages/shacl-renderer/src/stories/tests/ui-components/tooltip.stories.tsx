import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import Tooltip from "@/outputs/render/components/Tooltip/index.tsx";

type Story = StoryObj;

export default {
  title: "Tests/UI components/Tooltip",
};

const LONG_TIP =
  "A longer explanation, such as the description of a property, that takes a few lines to read. ".repeat(
    3,
  );
const CORNERS = {
  "top left": { top: 4, left: 4 },
  "top right": { top: 4, right: 4 },
  "bottom left": { bottom: 4, left: 4 },
  "bottom right": { bottom: 4, right: 4 },
  center: { top: "50%", left: "50%" },
};

// Wherever the anchor is, the whole tooltip is on screen, as wide as its text wants to be, clear of
// the anchor and pointing at it.
export const staysOnScreen: Story = {
  name: "Stays on screen beside its anchor",
  render: () => (
    <div className="shacl-renderer">
      {Object.entries(CORNERS).map(([name, position]) => (
        <div key={name} style={{ position: "fixed", ...position }}>
          <Tooltip bare enabled tip={LONG_TIP}>
            <button type="button" aria-label={name}>
              ?
            </button>
          </Tooltip>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const button of canvasElement.querySelectorAll("button")) {
      await userEvent.hover(button);
      await waitFor(() => {
        const tooltip = canvasElement.querySelector<HTMLElement>(".tooltip");
        expect(tooltip?.style.left).toBeTruthy();
        const tip = tooltip!.getBoundingClientRect();
        const anchor = button.getBoundingClientRect();
        expect(tip.left).toBeGreaterThanOrEqual(0);
        expect(tip.top).toBeGreaterThanOrEqual(0);
        expect(tip.right).toBeLessThanOrEqual(window.innerWidth);
        expect(tip.bottom).toBeLessThanOrEqual(window.innerHeight);
        expect(tip.width).toBeGreaterThan(200);
        const overlaps =
          tip.left < anchor.right &&
          tip.right > anchor.left &&
          tip.top < anchor.bottom &&
          tip.bottom > anchor.top;
        expect(overlaps).toBe(false);
      });
      await userEvent.unhover(button);
      await waitFor(() => expect(canvasElement.querySelector(".tooltip")).toBeNull());
    }
  },
};
