import { useModal } from "./useModal.ts";
import { Suspense, use, useState } from "react";
import { ErrorBoundary } from "../../ErrorBoundary.tsx";
import type { AddressBook } from "../../addressBook.ts";
import type { DuplicateGroup } from "../../duplicates.ts";
import { Waiting } from "../common.tsx";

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
type DuplicatesDialogProps = {
  book: AddressBook;
  // Open while there is one.
  duplicates?: Promise<DuplicateGroup[]>;
  onClose: () => void;
  onMerge: (group: DuplicateGroup) => void;
};
export function DuplicatesDialog({ book, duplicates, onClose, onMerge }: DuplicatesDialogProps) {
  const dialogRef = useModal(Boolean(duplicates));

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
                  <span className="duplicate__name">{person.name || "No name"}</span>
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
