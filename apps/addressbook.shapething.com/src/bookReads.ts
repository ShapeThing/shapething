import {
  type AddressBook,
  type AllContacts,
  type ContactShapes,
  readAllContacts,
  readShapes,
} from "./addressBook.ts";
import {
  type ContactListItem,
  listContacts,
  searchContacts,
  type TagCount,
  tagCounts,
} from "./contacts.ts";

// A list that could not be read shows its error in place, so the next search can still replace it.
// The tags are everyone's, also while a search shows only some people.
// `everyone` is the whole book whatever the search: what the tags and the birthdays come from.
export type ListResult =
  | { contacts: ContactListItem[]; everyone: ContactListItem[]; tags: TagCount[] }
  | { error: unknown };
const fetchList = (
  book: AddressBook,
  text: string,
  everyone: Promise<ContactListItem[]>,
): Promise<ListResult> =>
  Promise.all([text ? searchContacts(book.search, text) : undefined, everyone]).then(
    ([found, everyone]) => ({ contacts: found ?? everyone, everyone, tags: tagCounts(everyone) }),
    (error: unknown) => ({ error }),
  );
// What is read from one version of the book. Every view reads through it, so they all show the
// same version, and a change to the book is a new version (see Book's `changed`).
type BookReads = {
  // The list, of everyone or of who matches a search: each search read once per version.
  list: (text: string) => Promise<ListResult>;
  // Everyone's data in one graph: what the list and the birthdays show.
  all: () => Promise<AllContacts>;
};
function readVersion(book: AddressBook): BookReads {
  let everyone: Promise<ContactListItem[]> | undefined;
  let all: Promise<AllContacts> | undefined;
  const lists = new Map<string, Promise<ListResult>>();
  const readEveryone = () => {
    if (!everyone) {
      const promise = listContacts(book.search);
      everyone = promise;
      // A list that could not be read is read again by the next search.
      promise.catch(() => {
        if (everyone !== promise) return;
        everyone = undefined;
        all = undefined;
      });
    }
    return everyone;
  };
  return {
    list: (text) => {
      let list = lists.get(text);
      if (!list) {
        list = fetchList(book, text, readEveryone());
        lists.set(text, list);
      }
      return list;
    },
    all: () => (all ??= readEveryone().then((people) => readAllContacts(book, people))),
  };
}
/**
 * The reads of every version of the book, by its number: a render that waits for one finds the same
 * promises again. Kept until a later version shows, as the one on the page may still render.
 */
function bookReads(book: AddressBook) {
  const versions = new Map<number, BookReads>();
  const read = (version: number) => {
    let reads = versions.get(version);
    if (!reads) {
      reads = readVersion(book);
      versions.set(version, reads);
    }
    return reads;
  };
  const forgetBefore = (shown: number) => {
    for (const version of versions.keys()) if (version < shown) versions.delete(version);
  };
  // The shape as the folder had it when opened. Read again after a reset, see Book.
  let shapes: Promise<ContactShapes> | undefined;
  const initialShapes = () => (shapes ??= readShapes(book));
  return { read, forgetBefore, initialShapes };
}

// Per opened book, outside React state. Until Book is first shown, React throws its state away
// every time a render waits for a read, and tries again: kept in state, every try would start the
// reads anew, and wait for those, one try after another.
const readsOfBooks = new WeakMap<AddressBook, ReturnType<typeof bookReads>>();

export function readsOf(book: AddressBook) {
  let reads = readsOfBooks.get(book);
  if (!reads) {
    reads = bookReads(book);
    readsOfBooks.set(book, reads);
  }
  return reads;
}
