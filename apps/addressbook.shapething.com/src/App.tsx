import { Icon } from "@iconify/react";
import type { NamedNode } from "@rdfjs/types";
import { LocalStore } from "@shapething/localstore";
import { ShaclRenderer } from "@shapething/shacl-renderer";
import { Suspense, startTransition, use, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  addDummyPeople,
  addPeople,
  addTag,
  deleteContact,
  deleteUnlinkedFiles,
  draftContactGraph,
  mergeContacts,
  openAddressBook,
  readAllContacts,
  readContact,
  readShapes,
  readStyle,
  resetShape,
  saveContact,
  saveMerged,
  saveNewContact,
  SHAPE_FILE,
  STYLE_FILE,
  type AddressBook,
  type AllContacts,
  type ContactShapes,
} from "./addressBook.ts";
import {
  listContacts,
  onlyThese,
  searchContacts,
  tagCounts,
  tagKey,
  withTags,
  type ContactListItem,
  type TagRule,
  type TagCount,
} from "./contacts.ts";
import { duplicatesIn, type DuplicateGroup } from "./duplicates.ts";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { importSummary, planImport } from "./importPeople.ts";
import { parseVCards } from "./vcard.ts";

// The folder and the open person (their graph) are kept in the query string, to come back to.
const readParam = (name: string) => new URLSearchParams(location.search).get(name) ?? undefined;

// Which view of the book is shown: the list of people, or their birthdays in a calendar.
type BookView = "people" | "birthdays";

function writeParams(params: { folder?: string; contact?: string; view?: BookView }) {
  const search = new URLSearchParams();
  if (params.folder) search.set("folder", params.folder);
  if (params.contact) search.set("contact", params.contact);
  if (params.view === "birthdays") search.set("view", params.view);
  history.replaceState(null, "", `${location.pathname}${search.size ? `?${search}` : ""}`);
}

const supported = typeof globalThis.showDirectoryPicker === "function";

// vCard files, by extension or by type: not every system knows the type of a .vcf file.
const isVCardFile = (file: File) =>
  /\.(vcf|vcard)$/i.test(file.name) || /^text\/(x-)?vcard$/i.test(file.type);

// Reopens the folder of the last visit, when the browser still has permission for it.
const initialBook = (() => {
  const name = readParam("folder");
  return name && supported
    ? openAddressBook(name, { interactive: false }).catch(() => undefined)
    : Promise.resolve(undefined);
})();

// The folders opened before, read again every time the folder picker shows.
const listMounts = (): Promise<string[]> =>
  supported ? LocalStore.listMounts().catch(() => []) : Promise.resolve([]);

const Waiting = ({ children }: { children: string }) => <p className="waiting">{children}</p>;

export function App() {
  return (
    <Suspense fallback={<Waiting>Opening…</Waiting>}>
      <Shell />
    </Suspense>
  );
}

function Shell() {
  const [book, setBook] = useState<AddressBook | undefined>(use(initialBook));
  const [error, setError] = useState<string>();
  const [mountsPromise, setMountsPromise] = useState(listMounts);

  const open = async (name?: string) => {
    setError(undefined);
    const opened = await openAddressBook(name, { interactive: true }).catch((error: unknown) => {
      setError(String(error));
      return undefined;
    });
    if (!opened) return;
    writeParams({ folder: opened.name });
    setBook(opened);
  };

  const close = () => {
    writeParams({});
    setMountsPromise(listMounts());
    setBook(undefined);
  };

  if (!book) {
    return (
      // Its own boundary: Shell keeps its state while the picker waits for the folder list.
      <Suspense fallback={<Waiting>Opening…</Waiting>}>
        <FolderPicker mountsPromise={mountsPromise} onOpen={open} error={error} />
      </Suspense>
    );
  }
  return <Book key={book.name} book={book} onClose={close} />;
}

type FolderPickerProps = {
  mountsPromise: Promise<string[]>;
  onOpen: (name?: string) => void;
  error?: string;
};

function FolderPicker({ mountsPromise, onOpen, error }: FolderPickerProps) {
  const [mounts, setMounts] = useState(use(mountsPromise));
  const [removeError, setRemoveError] = useState<string>();

  // Only the connection is forgotten, the folder on disk stays as it is.
  const remove = async (name: string) => {
    setRemoveError(undefined);
    try {
      await LocalStore.removeMount(name);
      setMounts((mounts) => mounts.filter((mount) => mount !== name));
    } catch (error) {
      setRemoveError(String(error));
    }
  };

  return (
    <main className="cover">
      <h1 className="cover__title">Address book</h1>
      <p className="cover__lede">
        Your contacts, kept in a folder on this computer: one file per person, nothing sent
        anywhere. What a person holds is written in the folder's <code>{SHAPE_FILE}</code>, so you
        can change it.
      </p>
      {!supported ? (
        <p className="notice notice--error">
          This browser can't open folders on your computer. Open this page in Chrome or Edge.
        </p>
      ) : (
        <>
          <button type="button" className="button button--primary" onClick={() => onOpen()}>
            Open a folder
          </button>
          {mounts.length > 0 && (
            <section className="cover__recent" aria-labelledby="recent-title">
              <h2 id="recent-title" className="cover__subtitle">
                Opened before
              </h2>
              <ul className="ruled">
                {mounts.map((name) => (
                  <li key={name} className="ruled__row cover__folder">
                    <button type="button" className="cover__open" onClick={() => onOpen(name)}>
                      {name}
                    </button>
                    <button
                      type="button"
                      className="button button--quiet"
                      aria-label={`Forget ${name}`}
                      title="Removes it from this list. The folder itself is kept."
                      onClick={() => remove(name)}
                    >
                      Forget
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {error && <p className="notice notice--error">{error}</p>}
      {removeError && <p className="notice notice--error">{removeError}</p>}
    </main>
  );
}

// A list that could not be read shows its error in place, so the next search can still replace it.
// The tags are everyone's, also while a search shows only some people.
// `everyone` is the whole book whatever the search: what the tags and the birthdays come from.
type ListResult =
  | { contacts: ContactListItem[]; everyone: ContactListItem[]; tags: TagCount[] }
  | { error: unknown };

// `everyone` is read again only when the book changed: a search reuses it.
const fetchList = (
  book: AddressBook,
  text: string,
  everyone: Promise<ContactListItem[]>,
): Promise<ListResult> =>
  Promise.all([text ? searchContacts(book.search, text) : undefined, everyone]).then(
    ([found, everyone]) => ({ contacts: found ?? everyone, everyone, tags: tagCounts(everyone) }),
    (error: unknown) => ({ error }),
  );

// Who is being edited in the dialog: someone in the book, or a new person, saved on Save. Or people
// that are the same person, as one: the first, with everything the others have (see mergeContacts).
type Editing = { graph: NamedNode; isNew: boolean; name?: string; merge?: NamedNode[] };

// The groups someone said aren't the same person, by folder: kept in this browser only.
const notDuplicatesKey = (book: AddressBook) => `addressbook:not-duplicates:${book.name}`;

function readNotDuplicates(book: AddressBook): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(notDuplicatesKey(book)) ?? "[]");
    return Array.isArray(stored) ? stored.filter((key) => typeof key === "string") : [];
  } catch {
    return [];
  }
}

function writeNotDuplicates(book: AddressBook, keys: string[]) {
  try {
    localStorage.setItem(notDuplicatesKey(book), JSON.stringify(keys));
  } catch {
    // Not kept: the group shows again next time.
  }
}

function Book({ book, onClose }: { book: AddressBook; onClose: () => void }) {
  // Read once: the shape decides how every person is shown and edited.
  const [shapesPromise, setShapesPromise] = useState(() => readShapes(book));
  // Read once too: the folder's own styles for contacts, see STYLE_FILE.
  const [style, setStyle] = useState("");
  useEffect(() => {
    let current = true;
    readStyle(book)
      .then((css) => current && setStyle(css))
      .catch((error: unknown) => console.error(`${STYLE_FILE} could not be read:`, error));
    return () => {
      current = false;
    };
  }, [book]);
  // Asking whether to put the app's own contact shape back in the folder.
  const [resettingShape, setResettingShape] = useState(false);
  // Asking how many made-up people to add.
  const [generating, setGenerating] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Everyone in the book, read when it changes; a search only narrows it.
  const everyoneList = useRef<Promise<ContactListItem[]>>(undefined);
  const readEveryoneList = (changed: boolean) => {
    if (changed || !everyoneList.current) {
      const promise = listContacts(book.search);
      everyoneList.current = promise;
      // A list that could not be read is read again by the next search.
      promise.catch(() => {
        if (everyoneList.current === promise) everyoneList.current = undefined;
      });
    }
    return everyoneList.current;
  };
  const [listPromise, setListPromise] = useState(() => fetchList(book, "", readEveryoneList(true)));
  const searchTimeout = useRef<number>(undefined);
  const [openGraph, setOpenGraph] = useState(readParam("contact"));
  // The person to scroll to in the list once it shows them: picked in the calendar.
  const [reveal, setReveal] = useState<string>();
  const [view, setView] = useState<BookView>(
    readParam("view") === "birthdays" ? "birthdays" : "people",
  );
  const [editing, setEditing] = useState<Editing>();
  // Bumped on every save, so the open person is read again.
  const [revision, setRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ text: string; isError?: boolean }>();
  // Which tags the listed people have, and which they don't.
  const [tagFilter, setTagFilter] = useState<TagRule[]>([]);
  // Picking people to tag: who is picked, by graph. Kept while searching for more.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Map<string, ContactListItem>>(new Map());
  // The duplicates found, while their dialog is open.
  const [duplicates, setDuplicates] = useState<Promise<DuplicateGroup[]>>();
  const findDuplicates = () => setDuplicates(duplicatesIn(book.search));

  // The list shows what it had until the next one is there, see startTransition.
  // `changed`: the book changed, so everyone is read again. Not for a search.
  const refreshList = (search: string, changed = true) => {
    const promise = fetchList(book, search, readEveryoneList(changed));
    startTransition(() => {
      setListPromise(promise);
      setQuery(search);
    });
  };

  // Searching or filtering closes the open person: the list is then about who matches.
  const search = (value: string) => {
    if (openGraph) open(undefined);
    setText(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = window.setTimeout(() => refreshList(value.trim(), false), 200);
  };

  const open = (graph?: string) => {
    writeParams({ folder: book.name, contact: graph, view });
    setOpenGraph(graph);
  };

  const filterTags = (rules: TagRule[]) => {
    if (openGraph) open(undefined);
    setTagFilter(rules);
  };

  // Everyone's data, in one graph: what the list shows. Read again when someone joins or leaves
  // the book or is saved (the revision), not for a search, which only narrows the list.
  const everyone = useRef<{ key: string; promise: Promise<AllContacts> }>(undefined);
  const readEveryone = (people: ContactListItem[]) => {
    const key = `${revision} ${people.map(({ graph }) => graph.value).join(" ")}`;
    if (everyone.current?.key !== key) {
      everyone.current = { key, promise: readAllContacts(book, people) };
    }
    return everyone.current.promise;
  };

  const show = (next: BookView) => {
    writeParams({ folder: book.name, contact: openGraph, view: next });
    setView(next);
  };

  // A person picked in the calendar: shown in the list, opened and scrolled to.
  const openFromCalendar = (graph: string) => {
    writeParams({ folder: book.name, contact: graph, view: "people" });
    setOpenGraph(graph);
    setReveal(graph);
    setView("people");
  };

  // Adds the people in vCard files, chosen with the button or dropped on the page.
  const importFiles = async (files: File[]) => {
    setImportMessage(undefined);
    const vCards = files.filter(isVCardFile);
    if (vCards.length === 0) {
      setImportMessage({
        text: "Only vCard files (.vcf) can be imported. Export your contacts as one from your phone.",
        isError: true,
      });
      return;
    }
    setImporting(true);
    try {
      const contacts = (await Promise.all(vCards.map((file) => file.text()))).flatMap(parseVCards);
      if (contacts.length === 0) {
        setImportMessage({ text: "There are no contacts in this file.", isError: true });
        return;
      }
      const inBook = await listContacts(book.search);
      const plan = planImport(
        contacts,
        inBook.map(({ label }) => label),
      );
      await addPeople(book, plan.people);
      setImportMessage({ text: importSummary(plan) });
      refreshList(text.trim());
    } catch (error) {
      setImportMessage({
        text: `The contacts could not be imported: ${String(error)}`,
        isError: true,
      });
      refreshList(text.trim());
    } finally {
      setImporting(false);
    }
  };

  // Gives the picked people the tag. Returns what to say about it.
  const tagPicked = async (tag: string) => {
    const tagged = await addTag(
      book,
      [...picked.values()].map(({ graph }) => graph),
      tag,
    );
    setRevision((revision) => revision + 1);
    refreshList(text.trim());
    const already = picked.size - tagged;
    return [
      tagged ? `Added “${tag}” to ${peopleCount(tagged)}.` : "",
      already ? `${peopleCount(already)} had it already.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  const stopPicking = () => {
    setPicking(false);
    setPicked(new Map());
  };

  const [dragging, setDragging] = useState(false);
  const isFileDrag = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

  return (
    <div
      className={["book", view === "birthdays" && "book--calendar", dragging && "book--dropping"]
        .filter(Boolean)
        .join(" ")}
      onDragOver={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Only when leaving the page, not when moving between the elements on it.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setDragging(false);
        void importFiles([...event.dataTransfer.files]);
      }}
    >
      {/* After app.css in the document, so its rules win over the address book's own. */}
      {style && <style>{style}</style>}
      <header className="book__bar">
        {/* Home is the start, where a folder is picked: the same as Close folder. */}
        <a
          className="book__brand"
          href="/"
          onClick={(event) => {
            event.preventDefault();
            onClose();
          }}
        >
          <img src="/logo.svg" alt="ShapeThing" className="book__logo" />
          Addressbook
        </a>
        <div className="book__tools">
          <div className="book__views" role="group" aria-label="Show">
            <button
              type="button"
              className="button"
              aria-pressed={view === "people"}
              onClick={() => show("people")}
            >
              People
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={view === "birthdays"}
              onClick={() => show("birthdays")}
              title="Everyone's birthday in a calendar, with the age they turn"
            >
              Birthdays
            </button>
          </div>
          <BookMenu
            picking={picking}
            onAddPerson={() => setEditing({ graph: draftContactGraph(book), isNew: true })}
            onTagPeople={() => {
              if (picking) return stopPicking();
              // Picking is done in the list.
              show("people");
              setPicking(true);
            }}
            importing={importing}
            onImport={(files) => void importFiles(files)}
            onFindDuplicates={findDuplicates}
            onResetShape={() => setResettingShape(true)}
            onGenerate={() => setGenerating(true)}
            folderName={book.name}
            onClose={onClose}
          />
        </div>
      </header>

      {view === "birthdays" ? (
        <ErrorBoundary
          key={revision}
          fallback={(error) => <p className="notice notice--error">{String(error)}</p>}
        >
          <Birthdays
            book={book}
            shapesPromise={shapesPromise}
            listPromise={listPromise}
            onOpen={openFromCalendar}
          />
        </ErrorBoundary>
      ) : (
        <>
          <div className="finder">
            <search className="finder__search">
              <label className="finder__field">
                <span className="visually-hidden">Find someone</span>
                <svg className="finder__icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m15.5 15.5 5 5" />
                </svg>
                <input
                  type="search"
                  className="finder__input"
                  placeholder="Find someone"
                  autoComplete="off"
                  spellCheck={false}
                  value={text}
                  onChange={(event) => search(event.currentTarget.value)}
                />
              </label>
            </search>
          </div>

          {importMessage && (
            <p
              className={
                importMessage.isError
                  ? "notice notice--error import-notice"
                  : "notice import-notice"
              }
              role="status"
            >
              {importMessage.text}
            </p>
          )}

          <Suspense fallback={<Waiting>Reading the folder…</Waiting>}>
            <People
              shapesPromise={shapesPromise}
              readEveryone={readEveryone}
              reveal={reveal}
              onRevealed={() => setReveal(undefined)}
              listPromise={listPromise}
              query={query}
              tagFilter={tagFilter}
              onTagFilter={filterTags}
              picking={
                picking
                  ? { picked, onPick: setPicked, onTag: tagPicked, onDone: stopPicking }
                  : undefined
              }
              openGraph={openGraph}
              onOpen={open}
              onEdit={(person) =>
                setEditing({ graph: person.graph, isNew: false, name: person.label })
              }
              onAdd={() => setEditing({ graph: draftContactGraph(book), isNew: true })}
            />
          </Suspense>

          {/* From typing until the list shows who matches: the query only changes with the list. */}
          {text.trim() !== query && (
            <div className="searching" role="progressbar" aria-label="Searching" />
          )}
        </>
      )}

      <DuplicatesDialog
        book={book}
        duplicates={duplicates}
        onClose={() => setDuplicates(undefined)}
        onMerge={(group) => {
          setDuplicates(undefined);
          const [keep] = group.people;
          setEditing({
            graph: keep.graph,
            isNew: false,
            name: keep.names[0],
            merge: group.people.map(({ graph }) => graph),
          });
        }}
      />

      <ResetShapeDialog
        book={book}
        open={resettingShape}
        onClose={() => setResettingShape(false)}
        onReset={() => {
          setResettingShape(false);
          // Every view reads the shape again: the list, the open person and the calendar.
          setShapesPromise(readShapes(book));
          setRevision((revision) => revision + 1);
          refreshList(text.trim());
        }}
      />

      <GenerateDialog
        book={book}
        shapesPromise={shapesPromise}
        open={generating}
        onClose={() => setGenerating(false)}
        onGenerated={() => {
          setGenerating(false);
          refreshList(text.trim());
        }}
      />

      <EditDialog
        book={book}
        shapesPromise={shapesPromise}
        editing={editing}
        onClose={() => {
          // Merging is done from the duplicates: back to them.
          if (editing?.merge) findDuplicates();
          setEditing(undefined);
        }}
        onSaved={(graph) => {
          if (editing?.merge) findDuplicates();
          setEditing(undefined);
          setRevision((revision) => revision + 1);
          open(graph.value);
          refreshList(text.trim());
        }}
        onDeleted={() => {
          setEditing(undefined);
          open();
          refreshList(text.trim());
        }}
      />
    </div>
  );
}

const peopleCount = (count: number) => (count === 1 ? "1 person" : `${count} people`);

// What a click on a tag does: off, then only the people with it, then only the ones without it.
const NEXT_MODE = { off: "only", only: "not", not: "off" } as const;

const MODE_TEXT = {
  off: "",
  only: "showing only these",
  not: "leaving these out",
} as const;

// The tags in the list, each to show only the people with it or to leave them out.
function TagFilter({
  tags,
  rules,
  onChange,
}: {
  tags: TagCount[];
  rules: TagRule[];
  onChange: (rules: TagRule[]) => void;
}) {
  if (tags.length === 0) return null;
  const modeOf = (tag: string) =>
    rules.find((rule) => tagKey(rule.tag) === tagKey(tag))?.mode ?? "off";
  // A tag in the filter that nobody has any more stays, so it can be turned off.
  const shown = [
    ...tags,
    ...rules
      .filter(({ tag }) => !tags.some((count) => tagKey(count.tag) === tagKey(tag)))
      .map(({ tag }) => ({ tag, count: 0 })),
  ];
  const cycle = (tag: string) => {
    const next = NEXT_MODE[modeOf(tag)];
    const others = rules.filter((rule) => tagKey(rule.tag) !== tagKey(tag));
    // A tag keeps its place in the filter as it goes from only to not.
    const at = rules.findIndex((rule) => tagKey(rule.tag) === tagKey(tag));
    if (next === "off") onChange(others);
    else if (at === -1) onChange([...rules, { tag, mode: next }]);
    else onChange(rules.map((rule, index) => (index === at ? { tag, mode: next } : rule)));
  };

  return (
    <div className="tag-filter" role="group" aria-label="Filter by tag">
      {shown.map(({ tag, count }) => {
        const mode = modeOf(tag);
        return (
          <button
            key={tagKey(tag)}
            type="button"
            className="tag"
            data-mode={mode}
            title={
              mode === "off"
                ? "Show only the people with this tag"
                : mode === "only"
                  ? "Leave out the people with this tag"
                  : "Stop filtering by this tag"
            }
            onClick={() => cycle(tag)}
          >
            {mode === "not" && (
              <span className="tag__not" aria-hidden="true">
                not
              </span>
            )}
            <span className="tag__name">{tag}</span>
            <span className="tag__count" aria-label={`, ${peopleCount(count)}`}>
              {count}
            </span>
            {mode !== "off" && <span className="visually-hidden">, {MODE_TEXT[mode]}</span>}
          </button>
        );
      })}
      {rules.length > 0 ? (
        <button type="button" className="button button--quiet" onClick={() => onChange([])}>
          Show everyone
        </button>
      ) : (
        <span className="tag-filter__hint">
          Click a tag to show only those, twice to leave them out.
        </span>
      )}
    </div>
  );
}

type Picking = {
  picked: Map<string, ContactListItem>;
  onPick: (picked: Map<string, ContactListItem>) => void;
  // Tags the picked people, and says how that went.
  onTag: (tag: string) => Promise<string>;
  onDone: () => void;
};

// Below the list while picking: who is picked, and the tag to give them.
function Tagger({
  picking: { picked, onPick, onTag, onDone },
  shown,
  tags,
}: {
  picking: Picking;
  shown: ContactListItem[];
  tags: TagCount[];
}) {
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean }>();

  const allShownPicked = shown.length > 0 && shown.every(({ graph }) => picked.has(graph.value));
  const pickShown = (pick: boolean) => {
    const next = new Map(picked);
    for (const person of shown) {
      if (pick) next.set(person.graph.value, person);
      else next.delete(person.graph.value);
    }
    onPick(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Written as the book has it already, when it has it in another case.
    const value = tags.find((count) => tagKey(count.tag) === tagKey(tag))?.tag ?? tag.trim();
    if (!value || picked.size === 0) return;
    setBusy(true);
    setMessage(undefined);
    try {
      setMessage({ text: await onTag(value) });
      setTag("");
      // Tagged: the next tag is for other people.
      onPick(new Map());
    } catch (error) {
      setMessage({ text: `The tag could not be added: ${String(error)}`, isError: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tagger" aria-label="Tag the picked people">
      <div className="tagger__picked">
        <strong>
          {picked.size === 0 ? "Pick people above" : `${peopleCount(picked.size)} picked`}
        </strong>
        {shown.length > 0 && (
          <button
            type="button"
            className="button button--quiet"
            onClick={() => pickShown(!allShownPicked)}
          >
            {allShownPicked ? "Unpick the ones shown" : `Pick all ${shown.length} shown`}
          </button>
        )}
        {picked.size > 0 && !allShownPicked && (
          <button type="button" className="button button--quiet" onClick={() => onPick(new Map())}>
            Unpick all
          </button>
        )}
      </div>
      <form className="tagger__form" onSubmit={submit}>
        <label className="tagger__field">
          <span className="visually-hidden">Tag</span>
          <input
            className="tagger__input"
            list="tagger-tags"
            placeholder="A tag, such as family"
            autoComplete="off"
            value={tag}
            onChange={(event) => setTag(event.currentTarget.value)}
          />
        </label>
        <datalist id="tagger-tags">
          {tags.map(({ tag }) => (
            <option key={tagKey(tag)} value={tag} />
          ))}
        </datalist>
        <button
          type="submit"
          className={busy ? "button button--primary button--busy" : "button button--primary"}
          disabled={busy || picked.size === 0 || !tag.trim()}
        >
          {busy ? "Adding…" : "Add tag"}
        </button>
        <button type="button" className="button button--quiet" onClick={onDone}>
          Done
        </button>
      </form>
      {message && (
        <p
          className={
            message.isError ? "notice notice--error tagger__message" : "notice tagger__message"
          }
          role="status"
        >
          {message.text}
        </p>
      )}
    </section>
  );
}

type PeopleProps = {
  shapesPromise: Promise<ContactShapes>;
  // Everyone's data in one graph, read once for who is in the book (see Book's readEveryone).
  readEveryone: (everyone: ContactListItem[]) => Promise<AllContacts>;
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
function People({
  shapesPromise,
  readEveryone,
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
  const everyone = "error" in result ? undefined : use(readEveryone(result.everyone));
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

// Edit and Delete, at the top of the open person.
type BookMenuProps = {
  // Picking people to tag: the menu item turns it off again.
  picking: boolean;
  onAddPerson: () => void;
  onTagPeople: () => void;
  importing: boolean;
  onImport: (files: File[]) => void;
  onFindDuplicates: () => void;
  onResetShape: () => void;
  // Hidden: shown while Ctrl is held.
  onGenerate: () => void;
  // Named after the folder that is open.
  folderName: string;
  onClose: () => void;
};

/**
 * What is done to the book as a whole, in one menu: a popover, so it opens, closes on a click
 * elsewhere or Escape and is placed below its button by the browser itself.
 */
function BookMenu({
  picking,
  onAddPerson,
  onTagPeople,
  importing,
  onImport,
  onFindDuplicates,
  onResetShape,
  onGenerate,
  folderName,
  onClose,
}: BookMenuProps) {
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const ctrlHeld = useCtrlHeld();
  return (
    <>
      <button type="button" className="button book__menu-button" popoverTarget={menuId}>
        {importing ? "Importing…" : "Menu"}
      </button>
      <div ref={menuRef} id={menuId} popover="auto" className="menu" role="menu">
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={onAddPerson}
        >
          Add person
        </button>
        <button
          type="button"
          className="menu__item"
          role="menuitemcheckbox"
          aria-checked={picking}
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="Pick people from the list and give them all the same tag"
          onClick={onTagPeople}
        >
          {picking ? "Stop tagging" : "Tag people"}
        </button>
        <hr className="menu__divider" />
        <label
          className="menu__item"
          role="menuitem"
          title="A vCard file (.vcf), as your phone's Contacts app exports it. You can also drop it on the page."
        >
          <input
            type="file"
            className="visually-hidden"
            accept=".vcf,.vcard,text/vcard,text/x-vcard"
            multiple
            disabled={importing}
            onChange={(event) => {
              const files = [...(event.currentTarget.files ?? [])];
              // Cleared, so choosing the same file again is a change too.
              event.currentTarget.value = "";
              menuRef.current?.hidePopover();
              onImport(files);
            }}
          />
          Import contacts…
        </label>
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="People who are in the book twice, by name, email address or phone number"
          onClick={onFindDuplicates}
        >
          Find duplicates
        </button>
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title={`Replace ${SHAPE_FILE} in the folder with the one this app comes with`}
          onClick={onResetShape}
        >
          Reset contact shape…
        </button>
        <hr className="menu__divider" hidden={!ctrlHeld} />
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          hidden={!ctrlHeld}
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="Add made-up people, faked from the contact shape"
          onClick={onGenerate}
        >
          Generate dummy data…
        </button>
        <hr className="menu__divider" />
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={onClose}
        >
          Close folder&nbsp;<i>{folderName}</i>
        </button>
      </div>
    </>
  );
}

// Whether the Ctrl key is held down. CSS can't see the keyboard, so this is the one place it's read.
function useCtrlHeld() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const update = (event: KeyboardEvent) => setHeld(event.ctrlKey);
    // Let go of outside the page, the key up is never seen.
    const release = () => setHeld(false);
    window.addEventListener("keydown", update);
    window.addEventListener("keyup", update);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", update);
      window.removeEventListener("keyup", update);
      window.removeEventListener("blur", release);
    };
  }, []);
  return held;
}

type GenerateDialogProps = {
  book: AddressBook;
  shapesPromise: Promise<ContactShapes>;
  open: boolean;
  onClose: () => void;
  onGenerated: () => void;
};

// Adds made-up people, faked from the folder's contact shape, to try the address book out with.
function GenerateDialog({ book, shapesPromise, open, onClose, onGenerated }: GenerateDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const countId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog?.open) {
      setError(undefined);
      dialog?.showModal();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  const generate = async (count: number) => {
    setBusy(true);
    setError(undefined);
    try {
      await addDummyPeople(book, await shapesPromise, count);
      onGenerated();
    } catch (cause) {
      setError(`The people could not be generated: ${String(cause)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet sheet--small"
      aria-labelledby="generate-title"
      onClose={(event) => event.target === dialogRef.current && open && onClose()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const count = Number(new FormData(event.currentTarget).get("count"));
          void generate(count);
        }}
      >
        <h2 id="generate-title" className="sheet__title">
          Generate dummy data
        </h2>
        <p>
          Adds made-up people to this folder, each in a file of their own, filled in from{" "}
          <code>{SHAPE_FILE}</code>.
        </p>
        <label className="generate__field" htmlFor={countId}>
          How many people
        </label>
        <input
          id={countId}
          name="count"
          type="number"
          className="tagger__input"
          min={1}
          max={1000}
          defaultValue={10}
          required
          disabled={busy}
        />
        {error && (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="button" className="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            className={busy ? "button button--primary button--busy" : "button button--primary"}
            disabled={busy}
          >
            {busy ? "Generating…" : "Generate"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

type ResetShapeDialogProps = {
  book: AddressBook;
  open: boolean;
  onClose: () => void;
  onReset: () => void;
};

// Asks first: putting the app's own shape back loses whatever was changed in the folder's.
function ResetShapeDialog({ book, open, onClose, onReset }: ResetShapeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // A <dialog> is only modal when opened with showModal(), which has no declarative form.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog?.open) {
      setError(undefined);
      dialog?.showModal();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  const reset = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await resetShape(book);
      onReset();
    } catch (cause) {
      setError(`The shape could not be reset: ${String(cause)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet sheet--small"
      aria-labelledby="reset-shape-title"
      onClose={(event) => event.target === dialogRef.current && open && onClose()}
    >
      <h2 id="reset-shape-title" className="sheet__title">
        Reset the contact shape?
      </h2>
      <p>
        <code>{SHAPE_FILE}</code> in this folder decides how every person is shown and edited. This
        replaces it with the one this app comes with, so changes made to it are lost. The people
        themselves stay as they are.
      </p>
      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}
      <div className="sheet__actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={busy ? "button button--danger button--busy" : "button button--danger"}
          onClick={() => void reset()}
          disabled={busy}
        >
          {busy ? "Resetting…" : "Reset the shape"}
        </button>
      </div>
    </dialog>
  );
}

type BirthdaysProps = {
  book: AddressBook;
  shapesPromise: Promise<ContactShapes>;
  // The list's own query: the calendar reads the people it found, rather than listing them again.
  listPromise: Promise<ListResult>;
  onOpen: (graph: string) => void;
};

// Read once per mount: the view is mounted again after every save (keyed by the revision). The
// Suspense is inside, so waiting for the contacts keeps this one read rather than starting another.
function Birthdays({ book, shapesPromise, listPromise, onOpen }: BirthdaysProps) {
  const [contactsPromise] = useState(() =>
    listPromise.then((list) =>
      "error" in list ? Promise.reject(list.error) : readAllContacts(book, list.everyone),
    ),
  );
  return (
    <Suspense fallback={<Waiting>Reading the folder…</Waiting>}>
      <BirthdayCalendar
        shapesPromise={shapesPromise}
        contactsPromise={contactsPromise}
        onOpen={onOpen}
      />
    </Suspense>
  );
}

function BirthdayCalendar({
  shapesPromise,
  contactsPromise,
  onOpen,
}: {
  shapesPromise: Promise<ContactShapes>;
  contactsPromise: Promise<AllContacts>;
  onOpen: (graph: string) => void;
}) {
  const shapes = use(shapesPromise);
  const { dataGraph, graphOfPerson } = use(contactsPromise);
  if (shapes.nodeShapes.length === 0) return <MissingShape />;

  return (
    <div className="birthdays">
      <ShaclRenderer
        mode="calendar"
        shapesGraph={shapes.shapesGraph}
        nodeShapes={shapes.nodeShapes}
        dataGraph={dataGraph}
        enableInterfaceLanguageSwitcher={false}
        calendarViews={["month"]}
        // Photos are private: not sent through wsrv.nl to be resized.
        enableImageResizing={false}
        // As tall as its box, which fills the page below the header (see .book--calendar).
        calendarOptions={{ height: "100%" }}
        // A person in the calendar opens in the list, rather than at their IRI (their file).
        resolveLink={(href) => {
          const graph = graphOfPerson.get(href);
          return graph
            ? {
                onClick: (event) => {
                  event.preventDefault();
                  onOpen(graph.value);
                },
              }
            : undefined;
        }}
      />
    </div>
  );
}

const MissingShape = () => (
  <p className="notice notice--error">
    {SHAPE_FILE} needs a shape with <code>sh:targetClass schema:Person</code> to show a person
    through, and <code>&lt;#ContactTeaser&gt;</code> to list them with. Add them to the file, or
    reset the shape from the menu, and open the folder again.
  </p>
);

type DuplicatesDialogProps = {
  book: AddressBook;
  // Open while there is one.
  duplicates?: Promise<DuplicateGroup[]>;
  onClose: () => void;
  onMerge: (group: DuplicateGroup) => void;
};

function DuplicatesDialog({ book, duplicates, onClose, onMerge }: DuplicatesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (duplicates && !dialog?.open) dialog?.showModal();
    if (!duplicates && dialog?.open) dialog.close();
  }, [duplicates]);

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="duplicates-title"
      onClose={(event) => event.target === dialogRef.current && duplicates && onClose()}
    >
      {duplicates && (
        <>
          <header className="sheet__header">
            <h2 id="duplicates-title" className="sheet__title">
              Duplicates
            </h2>
            <button type="button" className="button button--quiet" onClick={onClose}>
              Close
            </button>
          </header>
          <ErrorBoundary
            fallback={(error) => (
              <p className="notice notice--error">The folder could not be read: {String(error)}</p>
            )}
          >
            <Suspense fallback={<Waiting>Looking for duplicates…</Waiting>}>
              <DuplicateGroups book={book} duplicates={duplicates} onMerge={onMerge} />
            </Suspense>
          </ErrorBoundary>
        </>
      )}
    </dialog>
  );
}

function DuplicateGroups({
  book,
  duplicates,
  onMerge,
}: Omit<DuplicatesDialogProps, "onClose"> & { duplicates: Promise<DuplicateGroup[]> }) {
  const groups = use(duplicates);
  const [notDuplicates, setNotDuplicates] = useState(() => readNotDuplicates(book));
  const shown = groups.filter(({ key }) => !notDuplicates.includes(key));

  const dismiss = (group: DuplicateGroup) => {
    const keys = [...notDuplicates, group.key];
    setNotDuplicates(keys);
    writeNotDuplicates(book, keys);
  };

  const forgotten = groups.length - shown.length;
  const showAgain = forgotten > 0 && (
    <button
      type="button"
      className="button button--quiet"
      onClick={() => {
        setNotDuplicates([]);
        writeNotDuplicates(book, []);
      }}
    >
      Show the {forgotten === 1 ? "one" : forgotten} marked as not the same again
    </button>
  );

  if (shown.length === 0) {
    return (
      <div className="duplicates__empty">
        <p>No one is in the book twice.</p>
        {showAgain}
      </div>
    );
  }

  return (
    <>
      <p className="duplicates__lede">
        {shown.length === 1 ? "1 group" : `${shown.length} groups`} of people that may be the same
        person.
      </p>
      <ul className="duplicates">
        {shown.map((group) => (
          <li key={group.key} className="duplicate">
            <ul className="duplicate__reasons">
              {group.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <ul className="ruled">
              {group.people.map((person) => (
                <li key={person.graph.value} className="ruled__row duplicate__person">
                  <span className="duplicate__name">{person.names.join(" / ") || "No name"}</span>
                  <span className="duplicate__details">
                    {[...person.emails, ...person.telephones].join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            <div className="duplicate__actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => onMerge(group)}
              >
                Merge…
              </button>
              <button type="button" className="button button--quiet" onClick={() => dismiss(group)}>
                Not the same person
              </button>
            </div>
          </li>
        ))}
      </ul>
      {showAgain}
    </>
  );
}

type EditDialogProps = {
  book: AddressBook;
  shapesPromise: Promise<ContactShapes>;
  editing?: Editing;
  onClose: () => void;
  onSaved: (graph: NamedNode) => void;
  // After Delete removed the person's file.
  onDeleted: () => void;
};

// The form is only there while the dialog is open: every opening starts from the folder as it is.
function EditDialog({
  book,
  shapesPromise,
  editing,
  onClose,
  onSaved,
  onDeleted,
}: EditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [deleteError, setDeleteError] = useState<string>();

  // Someone in the book can be deleted from here; a new person or a merge has no file to remove.
  const canDelete = editing && !editing.isNew && !editing.merge;
  const remove = async () => {
    if (!editing || !confirm("Delete this person? Their file is removed from the folder.")) return;
    setDeleteError(undefined);
    try {
      await deleteContact(book, editing.graph);
      onDeleted();
    } catch (error) {
      setDeleteError(`The person could not be deleted: ${String(error)}`);
    }
  };
  // Whether the form holds changes that Save would save. A ref: nothing shows it.
  const dirtyRef = useRef(false);

  // The files uploaded in the form, such as a photo: the service worker says which (see
  // public/folders-sw.js). Once the dialog closes, the ones the saved contact doesn't link to are
  // deleted - all of them when it was cancelled.
  useEffect(() => {
    if (!editing || !navigator.serviceWorker) return;
    const uploads: string[] = [];
    const onMessage = ({ data }: MessageEvent) => {
      if (data?.type === "uploaded") uploads.push(...data.urls);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      void deleteUnlinkedFiles(book, uploads).catch((error: unknown) => console.error(error));
    };
  }, [book, editing]);

  // A <dialog> is only modal when opened with showModal(), which has no declarative form.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (editing && !dialog?.open) {
      dirtyRef.current = false;
      setDeleteError(undefined);
      dialog?.showModal();
    }
    if (!editing && dialog?.open) dialog.close();
  }, [editing]);

  // Closing with changes asks first. A value being typed is only in the form once its field is
  // left, so the field is left first, and the answer waits until that change is counted.
  const requestClose = async () => {
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && dialogRef.current?.contains(active);
    if (typing) active.blur();
    await new Promise((resolve) => setTimeout(resolve));
    if (dirtyRef.current && !confirm("Close without saving? Your changes will be lost.")) {
      if (typing) active.focus();
      return;
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="sheet-title"
      // Escape, and a click beside the sheet, close it - after asking, see requestClose.
      closedby="any"
      onCancel={(event) => {
        // A second Escape right after one that asked can't be stopped: the browser closes then.
        if (event.target !== dialogRef.current || !event.cancelable) return;
        event.preventDefault();
        void requestClose();
      }}
      // The renderer's own dialogs are <dialog>s too, and their close events bubble up to here.
      onClose={(event) => event.target === dialogRef.current && editing && onClose()}
    >
      {editing && (
        <>
          <header className="sheet__header">
            <h2 id="sheet-title" className="sheet__title">
              {editing.merge
                ? `Merge ${editing.merge.length} people`
                : editing.isNew
                  ? "New person"
                  : `Edit ${editing.name ?? "person"}`}
            </h2>
          </header>
          {deleteError && <p className="notice notice--error">{deleteError}</p>}
          <ErrorBoundary
            key={editing.graph.value}
            fallback={(error) => <p className="notice notice--error">{String(error)}</p>}
          >
            <EditForm
              book={book}
              shapesPromise={shapesPromise}
              editing={editing}
              onSaved={onSaved}
              onDirtyChange={(dirty) => (dirtyRef.current = dirty)}
              // In the form's footer, before Update.
              formActions={
                <>
                  {canDelete && (
                    <button
                      type="button"
                      className="button button--quiet button--danger"
                      onClick={() => void remove()}
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button--quiet"
                    onClick={() => void requestClose()}
                  >
                    Cancel
                  </button>
                </>
              }
            />
          </ErrorBoundary>
        </>
      )}
    </dialog>
  );
}

type EditFormProps = Omit<EditDialogProps, "editing" | "onClose" | "onDeleted"> & {
  editing: Editing;
  onDirtyChange: (dirty: boolean) => void;
  // The dialog's own buttons, in the form's footer: Delete and Cancel.
  formActions: React.ReactNode;
};

function EditForm({
  book,
  shapesPromise,
  editing,
  onSaved,
  onDirtyChange,
  formActions,
}: EditFormProps) {
  // Doesn't suspend itself, see Person.
  const [contactPromise] = useState(() =>
    editing.merge ? mergeContacts(book, editing.merge) : readContact(book, editing.graph),
  );
  return (
    <Suspense fallback={<Waiting>Reading…</Waiting>}>
      {editing.merge && (
        <p className="notice merge-notice">
          Everything the {editing.merge.length} of them have is in one form now. Where they had
          something different that a person can only have one of, such as their name, keep the right
          one and remove the other. Saving keeps this person and removes the others.
        </p>
      )}
      <EditFormFields
        book={book}
        graph={editing.graph}
        isNew={editing.isNew}
        merge={editing.merge}
        shapesPromise={shapesPromise}
        contactPromise={contactPromise}
        onSaved={onSaved}
        onDirtyChange={onDirtyChange}
        formActions={formActions}
      />
    </Suspense>
  );
}

type ContactPromises = {
  shapesPromise: Promise<ContactShapes>;
  contactPromise: ReturnType<typeof readContact>;
};

type EditFormFieldsProps = ContactPromises & {
  book: AddressBook;
  graph: NamedNode;
  isNew: boolean;
  merge?: NamedNode[];
  onSaved: (graph: NamedNode) => void;
  onDirtyChange: (dirty: boolean) => void;
  formActions: React.ReactNode;
};

function EditFormFields({
  book,
  graph,
  isNew,
  merge,
  shapesPromise,
  contactPromise,
  onSaved,
  onDirtyChange,
  formActions,
}: EditFormFieldsProps) {
  const shapes = use(shapesPromise);
  const contact = use(contactPromise);
  const [error, setError] = useState<string>();
  if (shapes.formShapes.length === 0) return <MissingShape />;

  return (
    <>
      <ShaclRenderer
        mode="edit"
        shapesGraph={shapes.shapesGraph}
        nodeShapes={shapes.formShapes}
        dataGraph={contact.dataGraph}
        focusNode={contact.focusNode}
        enableLogicalBranchSwitching={false}
        enableWidgetSwitching={false}
        enableInterfaceLanguageSwitcher={false}
        enableImageResizing={false}
        formActions={formActions}
        onDirtyChange={onDirtyChange}
        onSubmit={async (result) => {
          setError(undefined);
          try {
            const quads = result.dataGraph.getQuads();
            // A new person's file is named after them, see saveNewContact.
            if (isNew) onSaved(await saveNewContact(book, graph, quads));
            else if (merge) {
              await saveMerged(book, merge, quads);
              onSaved(graph);
            } else {
              await saveContact(book, graph, quads);
              onSaved(graph);
            }
          } catch (error) {
            setError(String(error));
          }
        }}
      />
      {error && <p className="notice notice--error">{error}</p>}
    </>
  );
}
