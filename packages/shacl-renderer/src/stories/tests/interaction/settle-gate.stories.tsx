import type { StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { expect, waitFor } from "storybook/test";
import { SettleGate } from "@/outputs/render/contexts/settleGate.tsx";

// The SettleGate (outputs/render/contexts/settleGate.tsx) holds the first paint until no query of
// its QueryClient is fetching. It used to ask useIsFetching, which counts every query in the cache
// on every cache event; it now keeps track of the fetching queries itself, and only until it opens.
// A query here only finishes when the test says so, and the gate's timeout is far away, so what
// opens the gate is the query finishing - not the timeout.

let finish: (() => void) | undefined;
let fetches = 0;

function Value() {
  const { data } = useQuery({
    queryKey: ["settle-gate-value"],
    queryFn: () => {
      fetches++;
      return new Promise<string>((resolve) => (finish = () => resolve(`value ${fetches}`)));
    },
  });
  return <p className="value">{data ?? "no value yet"}</p>;
}

function Gate() {
  const queryClient = new QueryClient();
  return (
    <QueryClientProvider client={queryClient}>
      <SettleGate timeout={60000} indicator={<p className="indicator">Waiting</p>}>
        <Value />
      </SettleGate>
    </QueryClientProvider>
  );
}

export default {
  title: "Tests/Interaction/Settle gate",
  component: Gate,
  beforeEach: () => {
    finish = undefined;
    fetches = 0;
  },
};

type Story = StoryObj<typeof Gate>;

const gateOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLElement>(".st-settle-gate")!;

export const opensWhenNothingFetches: Story = {
  name: "Stays closed while a query fetches, opens once it is done",
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(finish).toBeDefined());
    // Longer than the quiet window the gate waits for: still closed, as the query still fetches.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(gateOf(canvasElement).getAttribute("aria-busy")).toBe("true");
    expect(canvasElement.querySelector(".indicator")).not.toBeNull();

    finish!();
    await waitFor(() => expect(gateOf(canvasElement).getAttribute("aria-busy")).toBeNull(), {
      timeout: 2000,
    });
    expect(canvasElement.querySelector(".value")?.textContent).toBe("value 1");
    expect(canvasElement.querySelector(".indicator")).toBeNull();
  },
};
