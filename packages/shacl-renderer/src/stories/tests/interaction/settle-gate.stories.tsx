import { useEffect, useState } from "react";
import type { StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { expect, spyOn, waitFor } from "storybook/test";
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

// A query made while its component renders is an event of the cache there and then. The gate has to
// hear of it after that render: React allows no state update of one component while another renders.
// It went wrong when what is around the gate rendered again just as a fetch finished: one render then
// had both the gate's new state and the next query.
function Next() {
  const { data } = useQuery({ queryKey: ["settle-gate-next"], queryFn: async () => "next value" });
  return <p className="next">{data ?? "no next value yet"}</p>;
}

function ValueThenNext({ renders }: { renders: number }) {
  const { data } = useQuery({
    queryKey: ["settle-gate-value"],
    queryFn: () => new Promise<string>((resolve) => (finish = () => resolve("value"))),
  });
  return <div data-renders={renders}>{data && <Next />}</div>;
}

function GateInBusyPage() {
  const [queryClient] = useState(() => new QueryClient());
  const [renders, setRenders] = useState(0);
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "success") {
          setRenders((count) => count + 1);
        }
      }),
    [queryClient],
  );
  return (
    <QueryClientProvider client={queryClient}>
      <SettleGate timeout={60000} indicator={<p className="indicator">Waiting</p>}>
        <ValueThenNext renders={renders} />
      </SettleGate>
    </QueryClientProvider>
  );
}

export const hearsOfQueriesAfterTheRender: Story = {
  name: "A query made during a render updates the gate after it",
  render: () => <GateInBusyPage />,
  play: async ({ canvasElement }) => {
    const errors = spyOn(console, "error");
    await waitFor(() => expect(finish).toBeDefined());
    finish!();
    await waitFor(() => expect(gateOf(canvasElement).getAttribute("aria-busy")).toBeNull(), {
      timeout: 2000,
    });
    expect(canvasElement.querySelector(".next")?.textContent).toBe("next value");
    const messages = errors.mock.calls.map(([message]) => String(message));
    errors.mockRestore();
    expect(messages.filter((message) => message.includes("Cannot update a component"))).toEqual([]);
  },
};
