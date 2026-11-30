import { LocalStore } from "@shapething/localstore";
import { Suspense, use, useState } from "react";
import { type AddressBook, openAddressBook } from "./addressBook.ts";
import { Book } from "./components/Book.tsx";
import { FolderPicker, supported } from "./components/FolderPicker.tsx";
import { Waiting } from "./components/common.tsx";
import { readParam } from "./url.ts";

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
    // The URL is the book's to write, see Book.
    setBook(opened);
  };

  const close = () => {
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
