import { Icon } from "@iconify/react";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { use, useEffect, useMemo, useRef } from "react";
import type { AllContacts, ContactShapes } from "../addressBook.ts";
import type { ListResult } from "../bookReads.ts";
import { type ContactListItem, onlyThese, type TagRule, withTags } from "../contacts.ts";
import { TagFilter } from "./TagFilter.tsx";
import { type Picking, Tagger } from "./Tagger.tsx";
import { MissingShape, peopleCount } from "./common.tsx";

type PeopleProps = {
  shapesPromise: Promise<ContactShapes>;
  // Everyone's data in one graph, of the book's version (see BookReads).
  readAll: () => Promise<AllContacts>;
  // A person to scroll to, once they are in the list; then onRevealed.
  reveal?: string;
  onRevealed: () => void;
  listPromise: Promise<ListResult>;
  query: string;
  tagFilter: TagRule[];
  onTagFilter: (rules: TagRule[]) => void;
  picking?: Picking;
  // The open person, by graph (their file).
  openGraph?: string;
  onOpen: (graph?: string) => void;
  onEdit: (person: ContactListItem) => void;
  onAdd: () => void;
};
// The list is the renderer's (mode "list"): how a person shows in it is up to the shape's roles.
// This only prepares the data: everyone in the book, narrowed to who the search and the tags leave.
export function People({
  shapesPromise,
  readAll,
  reveal,
  onRevealed,
  listPromise,
  query,
  tagFilter,
  onTagFilter,
  picking,
  openGraph,
  onOpen,
  onEdit,
  onAdd,
}: PeopleProps) {
  const shapes = use(shapesPromise);
  const result = use(listPromise);
  const everyone = "error" in result ? undefined : use(readAll());
  const contacts = "error" in result ? [] : withTags(result.contacts, tagFilter);
  // The renderer knows people by their IRI, the app by their graph (file).
  const byContact = new Map(contacts.map((person) => [person.contact.value, person]));
  const openContact = contacts.find(({ graph }) => graph.value === openGraph)?.contact.value;
  // Only who the search and the tags leave: everyone, when neither narrows the list.
  const narrowed = query !== "" || tagFilter.length > 0;
  const filterShape = useMemo(
    () => (narrowed ? onlyThese(contacts.map(({ contact }) => contact)) : undefined),
    // A new list of contacts comes with a new list result or filter, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, tagFilter, narrowed],
  );
  const picked = picking?.picked;
  const selection = useMemo(
    () => picked && new Set([...picked.values()].map(({ contact }) => contact.value)),
    [picked],
  );

  // Scrolled to once the list shows them, which the renderer does when it has read them; not in
  // the list (filtered out), not at all.
  const peopleRef = useRef<HTMLDivElement>(null);
  const revealContact = contacts.find(({ graph }) => graph.value === reveal)?.contact.value;
  useEffect(() => {
    if (!reveal) return;
    const container = peopleRef.current;
    if (!revealContact || !container) return onRevealed();
    const scroll = () => {
      const row = container.querySelector(`[data-resource="${CSS.escape(revealContact)}"]`);
      if (!row) return false;
      row.scrollIntoView({ block: "start" });
      onRevealed();
      return true;
    };
    if (scroll()) return;
    const observer = new MutationObserver(() => scroll() && observer.disconnect());
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [reveal, revealContact, onRevealed]);

  // Escape closes the open person, unless it's for something else first: a dialog or menu, which
  // it closes itself, or a field, where it clears or cancels what is typed.
  useEffect(() => {
    if (!openContact) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], :popover-open")) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      // Focus stays where it was in the list: on the person's name.
      const row = document.querySelector(`[data-resource="${CSS.escape(openContact)}"]`);
      onOpen();
      row?.querySelector<HTMLElement>(".st-list__open")?.focus();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  });

  if ("error" in result) {
    return (
      <p className="notice notice--error">The folder could not be read: {String(result.error)}</p>
    );
  }
  if (shapes.nodeShapes.length === 0 || shapes.teaserShapes.length === 0) return <MissingShape />;

  const filters = <TagFilter tags={result.tags} rules={tagFilter} onChange={onTagFilter} />;
  const tagger = picking && <Tagger picking={picking} shown={contacts} tags={result.tags} />;

  // What the list is: everyone, or who matches the search and has the tags.
  const describe = (count: string) =>
    [
      count,
      query && `match${count === "1 person" || count === "No one" ? "es" : ""} “${query}”`,
      tagFilter.length > 0 &&
        tagFilter
          .map(({ tag, mode }) => `${mode === "only" ? "tagged" : "not tagged"} “${tag}”`)
          .join(" and "),
    ]
      .filter(Boolean)
      .join(" ");

  if (contacts.length === 0) {
    if (narrowed) {
      return (
        <>
          {filters}
          <p className="status">{describe("No one")}.</p>
          {tagger}
        </>
      );
    }
    return (
      <div className="status">
        <p>No one in this address book yet.</p>
        <button type="button" className="button button--primary" onClick={onAdd}>
          Add the first person
        </button>
      </div>
    );
  }

  return (
    <>
      {filters}
      <p className="status" role="status">
        {describe(peopleCount(contacts.length))}
      </p>

      <div className="people" ref={peopleRef}>
        <ShaclRenderer
          mode="list"
          className="people__list"
          shapesGraph={shapes.shapesGraph}
          // Every person a row, as the teaser shape shows them.
          nodeShapes={shapes.teaserShapes}
          dataGraph={everyone!.dataGraph}
          filterShape={filterShape}
          enableLogicalBranchSwitching={false}
          enableWidgetSwitching={false}
          enableInterfaceLanguageSwitcher={false}
          // Photos are private: not sent through wsrv.nl to be resized.
          enableImageResizing={false}
          openListItem={openContact}
          onOpenListItemChange={(contact) =>
            onOpen(contact ? byContact.get(contact)?.graph.value : undefined)
          }
          // The open person, below their row, as the contact shape shows them.
          // Edit, at the end of the open person's row.
          renderListItemActions={(resource) => {
            const person = byContact.get(resource.value);
            return (
              person && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Edit"
                  title="Edit"
                  onClick={() => onEdit(person)}
                >
                  <Icon icon="tabler:pencil" aria-hidden="true" />
                </button>
              )
            );
          }}
          renderOpenListItem={(resource) => {
            const person = byContact.get(resource.value);
            return (
              person && (
                <>
                  <ShaclRenderer
                    mode="view"
                    shapesGraph={shapes.shapesGraph}
                    nodeShapes={shapes.nodeShapes}
                    dataGraph={everyone!.dataGraph}
                    focusNode={person.contact}
                    enableLogicalBranchSwitching={false}
                    enableWidgetSwitching={false}
                    enableInterfaceLanguageSwitcher={false}
                    enableImageResizing={false}
                    viewModeLabelLayout="columns"
                  />
                </>
              )
            );
          }}
          listSelection={selection}
          onListSelectionChange={(contactIris) => {
            if (!picking) return;
            // Also the ones picked before a search left them out.
            const known = new Map(byContact);
            for (const person of picking.picked.values()) known.set(person.contact.value, person);
            picking.onPick(
              new Map(
                [...contactIris].flatMap((contact) => {
                  const person = known.get(contact);
                  return person ? [[person.graph.value, person] as const] : [];
                }),
              ),
            );
          }}
        />
      </div>
      {tagger}
    </>
  );
}
