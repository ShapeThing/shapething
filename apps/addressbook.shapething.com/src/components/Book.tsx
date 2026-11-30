import { startTransition, Suspense, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "../ErrorBoundary.tsx";
import {
  addPeople,
  type AddressBook,
  addTag,
  draftContactGraph,
  readShapes,
  readStyle,
  STYLE_FILE,
} from "../addressBook.ts";
import { readsOf } from "../bookReads.ts";
import { type ContactListItem, listContacts, type TagRule } from "../contacts.ts";
import { type DuplicateGroup, duplicatesIn } from "../duplicates.ts";
import { importSummary, planImport } from "../importPeople.ts";
import { type BookView, readParam, writeParams } from "../url.ts";
import { parseVCards } from "../vcard.ts";
import { BirthdayCalendar } from "./BirthdayCalendar.tsx";
import { BookMenu } from "./BookMenu.tsx";
import { People } from "./People.tsx";
import { peopleCount, Waiting } from "./common.tsx";
import { DuplicatesDialog } from "./dialogs/DuplicatesDialog.tsx";
import { EditDialog, type Editing } from "./dialogs/EditDialog.tsx";
import { GenerateDialog } from "./dialogs/GenerateDialog.tsx";
import { ResetShapeDialog } from "./dialogs/ResetShapeDialog.tsx";

// vCard files, by extension or by type: not every system knows the type of a .vcf file.
const isVCardFile = (file: File) =>
  /\.(vcf|vcard)$/i.test(file.name) || /^text\/(x-)?vcard$/i.test(file.type);
export function Book({ book, onClose }: { book: AddressBook; onClose: () => void }) {
  // Read once: the shape decides how every person is shown and edited.
  const reads = readsOf(book);
  const [shapesPromise, setShapesPromise] = useState(reads.initialShapes);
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
  // The book's version: one more after every change to it, which every view reads again.
  const [version, setVersion] = useState(0);
  const current = reads.read(version);
  const listPromise = current.list(query);
  useEffect(() => reads.forgetBefore(version), [reads, version]);
  const searchTimeout = useRef<number>(undefined);
  const [openGraph, setOpenGraph] = useState(readParam("contact"));
  // The person to scroll to in the list once it shows them: picked in the calendar.
  const [reveal, setReveal] = useState<string>();
  const [view, setView] = useState<BookView>(
    readParam("view") === "birthdays" ? "birthdays" : "people",
  );
  const [editing, setEditing] = useState<Editing>();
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

  // The book changed: every view reads it again. What they show stays until the new version is
  // read, see startTransition.
  const changed = () => startTransition(() => setVersion((version) => version + 1));

  // Searching or filtering closes the open person: the list is then about who matches.
  const search = (value: string) => {
    if (openGraph) open(undefined);
    setText(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = window.setTimeout(
      () => startTransition(() => setQuery(value.trim())),
      200,
    );
  };

  const open = (graph?: string) => setOpenGraph(graph);

  const filterTags = (rules: TagRule[]) => {
    if (openGraph) open(undefined);
    setTagFilter(rules);
  };

  const show = (next: BookView) => setView(next);

  // The URL says what is shown, to come back to: written from it, and cleared once the folder
  // closes.
  useEffect(() => {
    writeParams({ folder: book.name, contact: openGraph, view });
    return () => writeParams({});
  }, [book.name, openGraph, view]);

  // A person picked in the calendar: shown in the list, opened and scrolled to.
  const openFromCalendar = (graph: string) => {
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
      changed();
    } catch (error) {
      setImportMessage({
        text: `The contacts could not be imported: ${String(error)}`,
        isError: true,
      });
      // Who was added before it failed shows too.
      changed();
    } finally {
      setImporting(false);
    }
  };

  // Gives the picked people the tag. Returns what to say about it.
  const tagPicked = async (tag: string) => {
    const tagged = await addTag(
      book,
      await shapesPromise,
      [...picked.values()].map(({ graph }) => graph),
      tag,
    );
    changed();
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
          resetKey={version}
          fallback={(error) => <p className="notice notice--error">{String(error)}</p>}
        >
          <Suspense fallback={<Waiting>Reading the folder…</Waiting>}>
            <BirthdayCalendar
              shapesPromise={shapesPromise}
              contactsPromise={current.all()}
              onOpen={openFromCalendar}
            />
          </Suspense>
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
              readAll={current.all}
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
            name: keep.name || undefined,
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
          startTransition(() => {
            setShapesPromise(readShapes(book));
            setVersion((version) => version + 1);
          });
        }}
      />

      <GenerateDialog
        book={book}
        shapesPromise={shapesPromise}
        open={generating}
        onClose={() => setGenerating(false)}
        onGenerated={() => {
          setGenerating(false);
          changed();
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
          changed();
          open(graph.value);
        }}
        onDeleted={() => {
          setEditing(undefined);
          open();
          changed();
        }}
      />
    </div>
  );
}
