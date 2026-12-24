// Read from the rendered form rather than from validationContext: what's on screen already
// accounts for everything that decides whether an error is shown at all (hasAttemptedSubmit's
// gating, ...), and in the order the user sees it. An error the user has to open something for is
// there too: a collapsed group has its messages in the document, and a tab that isn't active, whose
// fields aren't rendered, is marked itself (see useElementsWithViolations).
const MESSAGE_SELECTOR = '.st-validation-message[data-severity="Violation"]';
const TAB_SELECTOR = '[role="tab"][aria-selected="false"][data-severity="Violation"]';
// A per-value message (see PropertyUIComponentObject) targets its own value row, so a property with
// two invalid values is two stops; a property-wide one (e.g. sh:minCount) targets the whole field.
// A node-level message (see NodeValidationMessages) has no field of its own, so it targets its own
// summary block.
const TARGET_SELECTOR = ".st-property-object, .st-form-element, .st-node-validation";
const CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea, [contenteditable="true"]';
const FOCUSABLE_SELECTOR = `${CONTROL_SELECTOR}, button, [href], [tabindex]:not([tabindex="-1"])`;

// How long the fields of a tab that was just opened may take to load and show their errors.
const REVEAL_TIMEOUT_MS = 3000;
// And the input of a field that does show its error, which is a widget that may load after it.
const CONTROL_TIMEOUT_MS = 1000;

export type ErrorTarget = {
  // The field or value with the error, or the tab to open to get to it.
  element: HTMLElement;
  isTab: boolean;
  // For a tab after the active one: the active one's panel, which it comes after. All buttons of a
  // tab nav are before the panel, but the errors go by the order of the tabs.
  after?: HTMLElement;
};

function closedDetails(element: Element): HTMLDetailsElement[] {
  const closed: HTMLDetailsElement[] = [];
  let details = element.parentElement?.closest("details");
  while (details) {
    // A closed one still shows its summary.
    const summary = details.querySelector(":scope > summary");
    if (!details.open && !summary?.contains(element)) closed.push(details);
    details = details.parentElement?.closest("details");
  }
  return closed;
}

/** Opens the collapsed groups `element` is in, so it can be seen and focused. */
export function openCollapsedAround(element: Element) {
  for (const details of closedDetails(element)) details.open = true;
}

// The nav and its panel share a parent (see the two tabbed group widgets); searched from there, as
// the ids are only unique within one form.
const panelOf = (tab: Element) =>
  [
    ...(tab
      .closest('[role="tablist"]')
      ?.parentElement?.querySelectorAll<HTMLElement>(':scope > [role="tabpanel"]') ?? []),
  ].find((panel) => panel.id === tab.getAttribute("aria-controls"));

const follows = (reference: Node, node: Node) =>
  (reference.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function tabTarget(tab: HTMLElement): ErrorTarget {
  const active = tab.closest('[role="tablist"]')?.querySelector('[aria-selected="true"]');
  return {
    element: tab,
    isTab: true,
    after: active && follows(active, tab) ? panelOf(active) : undefined,
  };
}

function compareTargets(a: ErrorTarget, b: ErrorTarget): number {
  const [placeA, placeB] = [a.after ?? a.element, b.after ?? b.element];
  if (placeA === placeB) return follows(a.element, b.element) ? -1 : 1;
  if (a.after?.contains(placeB)) return 1;
  if (b.after?.contains(placeA)) return -1;
  return follows(placeA, placeB) ? -1 : 1;
}

/** Everything with an sh:Violation in the form, in the order the user gets to it. */
export function errorTargets(form: HTMLElement): ErrorTarget[] {
  const targets = new Map<HTMLElement, ErrorTarget>();
  for (const found of form.querySelectorAll<HTMLElement>(`${MESSAGE_SELECTOR}, ${TAB_SELECTOR}`)) {
    if (!found.checkVisibility() && closedDetails(found).length === 0) continue;
    const isTab = found.matches(TAB_SELECTOR);
    const element = isTab ? found : found.closest<HTMLElement>(TARGET_SELECTOR);
    if (element) targets.set(element, isTab ? tabTarget(element) : { element, isTab });
  }
  return [...targets.values()].sort(compareTargets);
}

/**
 * Where `target` is from `reference`: 1 after it, -1 before it, 0 when it is the one `reference` is
 * in.
 */
export function positionFrom(reference: HTMLElement, target: ErrorTarget): 1 | 0 | -1 {
  if (target.element.contains(reference)) return 0;
  if (target.after?.contains(reference)) return 1;
  return follows(reference, target.after ?? target.element) ? 1 : -1;
}

function firstEnabled(target: HTMLElement, selector: string): HTMLElement | undefined {
  return [...target.querySelectorAll<HTMLElement>(selector)].find(
    (element) => !(element as HTMLInputElement).disabled && element.checkVisibility(),
  );
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function waitFor<T>(find: () => T | undefined, timeout: number): Promise<T | undefined> {
  const deadline = performance.now() + timeout;
  for (;;) {
    const found = find();
    if (found || performance.now() > deadline) return found;
    await nextFrame();
  }
}

/**
 * Brings the user to `target`, opening the collapsed groups and tabs it is in, and focuses it.
 * `direction` picks which error of a tab: its first going forward, its last going back. Returns the
 * field it ended on.
 */
export async function goToError(
  target: ErrorTarget,
  direction: 1 | -1 = 1,
): Promise<HTMLElement | undefined> {
  const { element, isTab } = target;
  openCollapsedAround(element);
  if (isTab) {
    element.click();
    // The tab's fields only render now, and their widgets may still have to load.
    const inTab = await waitFor(() => {
      const panel = panelOf(element);
      return panel && errorTargets(panel).at(direction === 1 ? 0 : -1);
    }, REVEAL_TIMEOUT_MS);
    if (inTab) return goToError(inTab, direction);
  }
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  const focusable = isTab
    ? element
    : ((await waitFor(() => firstEnabled(element, CONTROL_SELECTOR), CONTROL_TIMEOUT_MS)) ??
      firstEnabled(element, FOCUSABLE_SELECTOR));
  focusable?.focus({ preventScroll: true });
  return element;
}

/**
 * For a submit that was refused: when none of the errors can be seen without opening something, goes
 * to the first one, so the form never refuses without saying why.
 */
export async function revealHiddenErrors(form: HTMLElement) {
  // The errors render after the validation that refused the submit.
  await nextFrame();
  const targets = await waitFor(() => {
    const found = errorTargets(form);
    return found.length > 0 ? found : undefined;
  }, REVEAL_TIMEOUT_MS);
  if (!targets || targets.some(({ element, isTab }) => !isTab && element.checkVisibility())) return;
  await goToError(targets[0]);
}
