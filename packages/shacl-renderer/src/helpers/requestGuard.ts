import { useEffect, useSyncExternalStore } from "react";

// Environment.enableExternalRequestApproval: while a renderer with it is mounted, the renderer
// contacts no other origin than the page's own until the user has allowed that origin. Every
// request the renderer makes goes through here: data through guardedFetch (it waits for the
// decision), images through useAllowedUrls (nothing is loaded until the origin is allowed). The
// decisions are kept per origin in localStorage, for every renderer on the page and the next
// visits. It is page-wide on purpose: one renderer with the setting guards a nested or neighbouring
// one too, since the page as a whole is what the user wants to keep from contacting other hosts.
// Requests the embedder's own page makes aren't seen.
//
// Components read the guard as one immutable state (useRequestGuard), replaced on every change, and
// decide with decisionIn(state, url): a value React (and the React Compiler) sees change, rather
// than module state read through a function, whose result the compiler would keep.

export type RequestDecision = "allow" | "deny";

export type RequestGuardState = {
  /**
   * The renderers with the setting that are mounted, in the order they were: the first shows the
   * panel asking for the origins (RequestApprovalPanel), the others don't repeat it.
   */
  activeRenderers: readonly string[];
  decisions: Readonly<Record<string, RequestDecision>>;
  /**
   * The origins something asked for that aren't decided yet, in the order they were first asked
   * for, with the number of requests (or images) waiting for each.
   */
  pending: readonly (readonly [origin: string, count: number])[];
};

const STORAGE_KEY = "shacl-renderer:request-origins";

function storedDecisions(): Record<string, RequestDecision> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

let state: RequestGuardState | undefined;
const currentState = (): RequestGuardState =>
  (state ??= { activeRenderers: [], decisions: storedDecisions(), pending: [] });

const waiters = new Map<string, ((decision: RequestDecision) => void)[]>();
const listeners = new Set<() => void>();

function update(change: (previous: RequestGuardState) => Partial<RequestGuardState>) {
  const previous = currentState();
  state = { ...previous, ...change(previous) };
  for (const listener of listeners) listener();
}

/** Called by a renderer with the setting while it is mounted: returns the release. */
export function activateRequestGuard(rendererId: string): () => void {
  update(({ activeRenderers }) => ({ activeRenderers: [...activeRenderers, rendererId] }));
  return () =>
    update(({ activeRenderers }) => {
      const index = activeRenderers.indexOf(rendererId);
      return { activeRenderers: activeRenderers.filter((_, i) => i !== index) };
    });
}

/** The origin a request to `url` contacts, or undefined for the page's own (and data:, blob:). */
export function externalOrigin(url: string | URL): string | undefined {
  const base = globalThis.location?.href;
  if (!URL.canParse(url, base)) return undefined;
  const parsed = new URL(url, base);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
  if (parsed.origin === globalThis.location?.origin) return undefined;
  return parsed.origin;
}

/** The decision for `url` in `state`: "allow" when the guard is off or the URL is the page's own. */
export function decisionIn(
  { activeRenderers, decisions }: RequestGuardState,
  url: string | URL,
): RequestDecision | "pending" {
  if (activeRenderers.length === 0) return "allow";
  const origin = externalOrigin(url);
  if (!origin) return "allow";
  return decisions[origin] ?? "pending";
}

function ask(origin: string) {
  update(({ pending }) =>
    pending.some(([known]) => known === origin)
      ? { pending: pending.map(([known, count]) => [known, known === origin ? count + 1 : count]) }
      : { pending: [...pending, [origin, 1]] },
  );
}

/** Allows or denies `origin` from now on, and lets everything waiting for it go on. */
export function decideOrigin(origin: string, decision: RequestDecision): void {
  update(({ decisions, pending }) => ({
    decisions: { ...decisions, [origin]: decision },
    pending: pending.filter(([known]) => known !== origin),
  }));
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(currentState().decisions));
  } catch {
    // Private mode or storage full: remembered for this page only.
  }
  for (const resolve of waiters.get(origin) ?? []) resolve(decision);
  waiters.delete(origin);
}

/**
 * Forgets every decision, here and in localStorage: for stories and tests. Requests still held
 * stay asked for: a cache (ontologyLabels', Comunica's) may hand the same held request to the next
 * renderer, which can then still be answered.
 */
export function forgetRequestDecisions(): void {
  globalThis.localStorage?.removeItem(STORAGE_KEY);
  askedUrls.clear();
  update(() => ({
    decisions: {},
    pending: [...waiters].map(([origin, held]) => [origin, held.length] as const),
  }));
}

const blocked = (url: string) =>
  new TypeError(`The request to ${url} was blocked: its origin is not allowed`);

/**
 * fetch, held until the user decided on the origin when the guard is on: an allowed origin is
 * fetched, a denied one fails the way an unreachable host does (a TypeError), so every caller's
 * own handling of a failed request applies.
 */
export const guardedFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : input.toString();
  let decision = decisionIn(currentState(), url);
  if (decision === "pending") {
    const origin = externalOrigin(url)!;
    decision = await new Promise<RequestDecision>((resolve) => {
      waiters.set(origin, [...(waiters.get(origin) ?? []), resolve]);
      ask(origin);
    });
  }
  if (decision === "deny") throw blocked(url);
  return fetch(input, init);
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The guard's state, re-rendering on every change: an origin asked for or decided, a renderer. */
export const useRequestGuard = (): RequestGuardState =>
  useSyncExternalStore(subscribe, currentState, currentState);

// The URLs whose origin was asked for, once each: a re-render must not count it again.
const askedUrls = new Set<string>();

/** Asks for the origins of these URLs (undecided ones; each URL once), after rendering. */
export function useAskForUrls(guard: RequestGuardState, urls: string[]): void {
  const key = urls.filter((url) => decisionIn(guard, url) === "pending").join(" ");
  useEffect(() => {
    for (const url of key ? key.split(" ") : []) {
      if (askedUrls.has(url)) continue;
      askedUrls.add(url);
      ask(externalOrigin(url)!);
    }
  }, [key]);
}

/**
 * Whether every URL may be loaded now, for an <img>, <audio>, <video> or map that loads `urls`
 * itself: false while an origin is undecided (it is asked for) or denied. Re-renders once decided.
 */
export function useAllowedUrls(...urls: (string | undefined)[]): boolean {
  const guard = useRequestGuard();
  const present = urls.filter((url): url is string => !!url);
  useAskForUrls(guard, present);
  return present.every((url) => decisionIn(guard, url) === "allow");
}
