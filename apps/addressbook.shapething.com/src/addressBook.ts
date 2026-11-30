import type { NamedNode, Quad, Quad_Subject } from "@rdfjs/types";
import { LocalStore } from "@shapething/localstore";
import { rdf } from "@shapething/shacl-renderer";
import { TextStore } from "@shapething/textstore";
import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import contactStyle from "./addressbook.shapething.com.css?raw";
import contactShape from "./addressbook.shapething.com.ttl?raw";
import { tagKey, type ContactListItem } from "./contacts.ts";
import { fileNameFor, freeFileName } from "./fileName.ts";
import { shareFolder } from "./foldersWorker.ts";
import { personQuads, type NewPerson } from "./importPeople.ts";
import {
  FORM_SHAPE,
  isA,
  labelIn,
  LIST_SHAPE,
  PERSON,
  personShapes,
  rolePaths,
  TAG_ROLE,
  VIEW_SHAPE,
} from "./roles.ts";

const factory = new DataFactory();

// Written as schema: in the contact files.
const SCHEMA = "https://schema.org/";

// The shape every contact is shown and edited through, and the styles they are shown with. Each is
// written into the folder when it has none yet, and never after that: from then on the file belongs
// to the folder's owner. In a folder of their own, apart from the people, and not hidden: they are
// there to be edited.
export const SHAPE_FILE = "app/addressbook.shapething.com.ttl";
export const STYLE_FILE = "app/addressbook.shapething.com.css";
// Where new contacts go, one file each.
const CONTACTS_FOLDER = "contacts";

export type AddressBook = {
  name: string;
  // The folder: each Turtle file is a graph, named after its path appended to the base IRI.
  store: LocalStore;
  // The same folder, with fuzzy text search over its literals. All queries go through this one.
  search: TextStore;
};

// Until the folder's .config sets a base IRI, its graphs are named
// <{origin}/folders/{folder}/{path}>. Relative IRIs in the files resolve against it, and the
// service worker (public/folders-sw.js) serves the folder's other files there, such as a photo:
// <ada-lovelace.jpg> in contacts/ada-lovelace.ttl is an address an <img> loads.
const folderBase = (folder: string) => `${location.origin}/folders/${encodeURIComponent(folder)}/`;

/**
 * Mounts a folder that was opened before (by name) or asks for a new one, and gives it the
 * contact shape when it has none. Reading and writing a folder needs permission, given again on
 * every visit unless the browser remembers it: with `interactive` it is asked for, which only
 * works right after a click.
 */
export async function openAddressBook(
  name: string | undefined,
  { interactive }: { interactive: boolean },
): Promise<AddressBook | undefined> {
  const store = new LocalStore({ baseUri: new URL("file:///") });
  await store.mount(name);
  const folder = store.getFolderName();
  if (!folder || !(await store.requestPermission({ interactive }))) return undefined;

  // Its photos are served at its base IRI, see foldersWorker.ts.
  shareFolder(store.getDirectoryHandle()!);
  // Names the graphs after this folder.
  store.setBaseUri(new URL(folderBase(folder)));
  // The .config could not be read while mounting when permission was only given just now.
  await store.loadConfig();
  await addContactShape(store);
  return { name: folder, store, search: new TextStore({ store }) };
}

// The shape and the styles, each written when the folder has none yet. Written as text, so the
// explanation at the top of the file stays in it.
async function addContactShape(store: LocalStore) {
  if (!(await store.hasFile(SHAPE_FILE))) await store.writeFile(SHAPE_FILE, contactShape);
  if (!(await store.hasFile(STYLE_FILE))) await store.writeFile(STYLE_FILE, contactStyle);
}

/** The folder's styles for contacts, as text: none when its owner deleted the file. */
export async function readStyle(book: AddressBook): Promise<string> {
  return (await (await book.store.readFile(STYLE_FILE))?.text()) ?? "";
}

/**
 * Puts the contact shape this app comes with back in the folder, in place of the one there, so
 * what was changed in it is gone. Read it again with readShapes.
 */
export async function resetShape(book: AddressBook) {
  await book.store.writeFile(SHAPE_FILE, contactShape);
}

// The graph of a file in the folder, by its path without .ttl: contacts/x is <{base}contacts/x>.
const graphOf = ({ store }: AddressBook, path: string) => factory.namedNode(store.fileIri(path));

export const shapeGraph = (book: AddressBook) => graphOf(book, SHAPE_FILE.replace(/\.ttl$/, ""));

/**
 * Who a new person is while they're being added: their name, and so their file, is only known when
 * the form is saved (see saveNewContact). Never written: unique, so it reads as no one.
 */
export const draftContactGraph = (book: AddressBook) =>
  graphOf(book, `${CONTACTS_FOLDER}/draft-${crypto.randomUUID()}`);

// The graph, and so the file, of a new person: named after them, contacts/ada-lovelace.ttl.
async function contactGraphFor(book: AddressBook, name: string) {
  const fileName = await freeFileName(fileNameFor(name), (fileName) =>
    book.store.hasFile(`${CONTACTS_FOLDER}/${fileName}.ttl`),
  );
  return graphOf(book, `${CONTACTS_FOLDER}/${fileName}`);
}

// The IRI `from` becomes `to` everywhere in the quads, and so do IRIs of fragments of it (#...).
const renameIri = (quads: Quad[], from: NamedNode, to: NamedNode): Quad[] => {
  const rename = <T extends Quad["subject"] | Quad["object"]>(term: T): T => {
    if (term.termType !== "NamedNode") return term;
    if (term.value === from.value) return to as T;
    if (term.value.startsWith(`${from.value}#`)) {
      return factory.namedNode(to.value + term.value.slice(from.value.length)) as T;
    }
    return term;
  };
  return quads.map((quad) =>
    factory.quad(rename(quad.subject), quad.predicate, rename(quad.object)),
  );
};

// The triples of one graph, in the default graph: how the renderer reads and writes them.
async function readGraph({ store }: AddressBook, graph: NamedNode): Promise<RdfStore> {
  const result = RdfStore.createDefault();
  // The stream is async iterable, the RDF/JS Stream type just does not say so.
  for await (const quad of store.match(null, null, null, graph) as unknown as AsyncIterable<Quad>) {
    result.addQuad(factory.quad(quad.subject, quad.predicate, quad.object));
  }
  return result;
}

// The shapes that target schema:Person, told apart by what they are for (see roles.ts).
export type ContactShapes = {
  shapesGraph: RdfStore;
  // The node shapes a contact is shown through: the ab:ViewShape, and any other but the form and
  // the list's.
  nodeShapes: Quad_Subject[];
  // The node shapes a contact is edited through: the ab:FormShape, and the same others.
  formShapes: Quad_Subject[];
  // The ab:ListShape: the shape the list shows every contact through.
  teaserShapes: Quad_Subject[];
};

/**
 * The contact shape as it is in the folder. Read once per opened folder: the store keeps what it
 * has parsed, so a change made to the file outside the address book shows after reopening it.
 */
export async function readShapes(book: AddressBook): Promise<ContactShapes> {
  const shapesGraph = await readGraph(book, shapeGraph(book));
  const shapes = personShapes(shapesGraph);
  const is = (type: NamedNode) => (shape: Quad_Subject) => isA(shapesGraph, shape, type);
  const isNot =
    (...types: NamedNode[]) =>
    (shape: Quad_Subject) =>
      !types.some((type) => isA(shapesGraph, shape, type));
  return {
    shapesGraph,
    nodeShapes: shapes.filter(isNot(FORM_SHAPE, LIST_SHAPE)),
    formShapes: shapes.filter(isNot(VIEW_SHAPE, LIST_SHAPE)),
    teaserShapes: shapes.filter(is(LIST_SHAPE)),
  };
}

export type AllContacts = {
  // Every contact's triples together, in the default graph: what the birthdays calendar shows.
  dataGraph: RdfStore;
  // Which graph (file) each person is in, by the person's IRI - to open them from the calendar.
  graphOfPerson: Map<string, NamedNode>;
};

/**
 * Every contact in `contacts` (the list's own, see listContacts), read into one store: each one's
 * graph (file) read as readContact reads it. Blank nodes are parsed per file, so two files' stay
 * apart.
 */
export async function readAllContacts(
  book: AddressBook,
  contacts: ContactListItem[],
): Promise<AllContacts> {
  const graphs = await Promise.all(contacts.map(({ graph }) => readGraph(book, graph)));
  const dataGraph = RdfStore.createDefault();
  for (const graph of graphs) for (const quad of graph.getQuads()) dataGraph.addQuad(quad);
  return {
    dataGraph,
    graphOfPerson: new Map(contacts.map(({ contact, graph }) => [contact.value, graph])),
  };
}

export type ContactData = {
  dataGraph: RdfStore;
  // The schema:Person in the graph, or the graph's own IRI for a new contact.
  focusNode: NamedNode;
};

export async function readContact(book: AddressBook, graph: NamedNode): Promise<ContactData> {
  const dataGraph = await readGraph(book, graph);
  const person = dataGraph
    .getQuads(null, rdf("type"), PERSON)
    .find((quad) => quad.subject.termType === "NamedNode")?.subject as NamedNode | undefined;
  return { dataGraph, focusNode: person ?? graph };
}

// The literals changed, so the search index is built again. Not waited for: a search waits for it
// itself, and fails with its error when the index can't be built.
const reindex = (book: AddressBook) => void book.search.reindex().catch(() => undefined);

/**
 * Writes the contact's graph, as a whole: blank nodes can't be matched for deletion between two
 * parses of the file. Creates the file of a new contact.
 */
export async function saveContact(book: AddressBook, graph: NamedNode, quads: Quad[]) {
  const before = filesLinkedIn(book, (await readGraph(book, graph)).getQuads());
  await book.store.replaceGraph(graph, quads, { schema: SCHEMA });
  const after = new Set(filesLinkedIn(book, quads));
  await deleteUnlinkedFiles(
    book,
    before.filter((file) => !after.has(file)),
  );
  reindex(book);
}

/**
 * The files in the folder the quads link to, other than its graphs: a photo,
 * <{base}contacts/ada-lovelace.jpg>. A graph's IRI has no extension, see graphOf.
 */
const filesLinkedIn = ({ store }: AddressBook, quads: Quad[]) => [
  ...new Set(
    quads
      .map(({ object }) => object)
      .filter(
        (object) =>
          object.termType === "NamedNode" && /\.\w+$/.test(store.filePath(object.value) ?? ""),
      )
      .map(({ value }) => value),
  ),
];

/**
 * Deletes the files no graph in the folder links to any more: a photo removed from a contact, of a
 * contact that is deleted, or uploaded in a form that wasn't saved. One another contact links to
 * too stays, and so does anything outside this folder.
 */
export async function deleteUnlinkedFiles(book: AddressBook, files: string[]) {
  for (const file of files) {
    const path = book.store.filePath(file);
    if (!path) continue;
    const links = book.store.match(null, null, factory.namedNode(file), null);
    // The stream is async iterable, the RDF/JS Stream type just does not say so.
    let isLinked = false;
    for await (const _ of links as unknown as AsyncIterable<Quad>) {
      isLinked = true;
      break;
    }
    if (!isLinked) await book.store.removeFile(path);
  }
}

/**
 * Writes a new person, entered in the form as `draft`, to a file named after them as the list
 * shows them (see labelIn): contacts/ada-lovelace.ttl. Returns their graph.
 */
export async function saveNewContact(
  book: AddressBook,
  shapes: ContactShapes,
  draft: NamedNode,
  quads: Quad[],
) {
  const graph = await contactGraphFor(book, labelIn(shapes.shapesGraph, quads, draft));
  await saveContact(book, graph, renameIri(quads, draft, graph));
  return graph;
}

// Extensions for media types whose subtype isn't one: image/jpeg is .jpg.
const EXTENSIONS: Record<string, string> = { jpeg: "jpg", "svg+xml": "svg" };

/**
 * A photo that came in a vCard file itself, a data: URI, written next to the person's file:
 * contacts/ada-lovelace.jpg beside contacts/ada-lovelace.ttl. Returns its IRI. A web address is
 * kept as it is.
 */
async function photoFile(book: AddressBook, graph: NamedNode, photo: string) {
  if (!photo.startsWith("data:")) return photo;
  const image = await (await fetch(photo)).blob();
  const subtype = image.type.split("/")[1] ?? "jpeg";
  const extension = EXTENSIONS[subtype] ?? subtype;
  const path = `${book.store.filePath(graph.value)}.${extension}`;
  await book.store.writeFile(path, image);
  return book.store.fileIri(path);
}

/**
 * Adds people, each in a file of their own named after them, with the properties of the contact
 * shape (see personQuads). The search index is built again once, after the last one.
 */
export async function addPeople(book: AddressBook, people: NewPerson[]) {
  try {
    for (const person of people) {
      const graph = await contactGraphFor(book, person.name);
      const photo = person.photo && (await photoFile(book, graph, person.photo));
      await book.store.replaceGraph(graph, personQuads(graph, { ...person, photo }), {
        schema: SCHEMA,
      });
    }
  } finally {
    // Also after a failure part way: who was written is found.
    reindex(book);
  }
}

/**
 * Adds `count` made-up people, each faked from the folder's contact shape by the renderer's
 * generate() and written to a file of their own named after them, as a new contact is. For trying
 * the address book out. The search index is built again once, after the last one.
 */
export async function addDummyPeople(book: AddressBook, shapes: ContactShapes, count: number) {
  // Loaded only when asked for: it brings faker.js along.
  const { generate } = await import("@shapething/shacl-renderer/tools");
  try {
    for (let index = 0; index < count; index++) {
      const draft = draftContactGraph(book);
      const dataGraph = await generate({ ...shapes, focusNode: draft });
      const quads = dataGraph.getQuads();
      const graph = await contactGraphFor(book, labelIn(shapes.shapesGraph, quads, draft));
      await book.store.replaceGraph(graph, renameIri(quads, draft, graph), { schema: SCHEMA });
    }
  } finally {
    // Also after a failure part way: who was written is found.
    reindex(book);
  }
}

/**
 * Gives every one of the people (their graphs) the tag, in the property with ab:TagRole (the first,
 * when more have it). Someone who has it already, in any case, is left as they are. Returns how
 * many people got it.
 */
export async function addTag(
  book: AddressBook,
  shapes: ContactShapes,
  graphs: NamedNode[],
  tag: string,
) {
  const [tags] = rolePaths(shapes.shapesGraph, TAG_ROLE);
  if (!tags) throw new Error(`${SHAPE_FILE} has no property with ab:TagRole to put tags in`);
  const value = tag.trim();
  const key = tagKey(value);
  let tagged = 0;
  try {
    for (const graph of graphs) {
      const { dataGraph, focusNode } = await readContact(book, graph);
      const has = dataGraph
        .getQuads(focusNode, tags)
        .some(({ object }) => object.termType === "Literal" && tagKey(object.value) === key);
      if (has || dataGraph.size === 0) continue;
      const quads = [
        ...dataGraph.getQuads(),
        factory.quad(focusNode, tags, factory.literal(value)),
      ];
      await book.store.replaceGraph(graph, quads, { schema: SCHEMA });
      tagged++;
    }
  } finally {
    // Also after a failure part way: who was tagged is found.
    if (tagged) reindex(book);
  }
  return tagged;
}

// Blank nodes from another file, renamed so they can't be taken for those of this one.
const renameBlankNodes = (quads: Quad[], prefix: string): Quad[] => {
  const rename = <T extends Quad["subject"] | Quad["object"]>(term: T): T =>
    term.termType === "BlankNode" ? (factory.blankNode(`${prefix}_${term.value}`) as T) : term;
  return quads.map((quad) =>
    factory.quad(rename(quad.subject), quad.predicate, rename(quad.object)),
  );
};

const termId = (term: Quad["object"]) =>
  term.termType === "Literal"
    ? `"${term.value}"@${term.language}^^${term.datatype.value}`
    : `${term.termType} ${term.value}`;

/**
 * The quads without the blank nodes of `subject` that say the same as one before them: two
 * people's identical address, merged, is one address. Blank nodes with blank nodes in them are
 * kept, as they can't be told apart this simply.
 */
export function withoutDoubleBlankNodes(quads: Quad[], subject: NamedNode): Quad[] {
  const about = (node: Quad["object"]) => quads.filter((quad) => quad.subject.equals(node));
  const seen = new Set<string>();
  const dropped = new Set<string>();
  for (const quad of quads) {
    if (!quad.subject.equals(subject) || quad.object.termType !== "BlankNode") continue;
    const own = about(quad.object);
    if (own.some(({ object }) => object.termType === "BlankNode")) continue;
    const signature = [
      quad.predicate.value,
      ...own.map(({ predicate, object }) => `${predicate.value} ${termId(object)}`).sort(),
    ].join("\n");
    if (seen.has(signature)) dropped.add(quad.object.value);
    seen.add(signature);
  }
  return quads.filter(
    ({ subject, object }) =>
      !(subject.termType === "BlankNode" && dropped.has(subject.value)) &&
      !(object.termType === "BlankNode" && dropped.has(object.value)),
  );
}

/**
 * The people (their graphs) as one: everything each of them has, said of the first. Not written:
 * it is shown in the form, where the user picks between what they had differently (two names),
 * and saved from there (see saveMerged).
 */
export async function mergeContacts(
  book: AddressBook,
  [keep, ...others]: NamedNode[],
): Promise<ContactData> {
  const kept = await readContact(book, keep);
  const quads = kept.dataGraph.getQuads();
  for (const [index, graph] of others.entries()) {
    const other = await readContact(book, graph);
    quads.push(
      ...renameBlankNodes(
        renameIri(other.dataGraph.getQuads(), other.focusNode, kept.focusNode),
        `merged${index}`,
      ),
    );
  }
  const dataGraph = RdfStore.createDefault();
  for (const quad of withoutDoubleBlankNodes(quads, kept.focusNode)) dataGraph.addQuad(quad);
  return { dataGraph, focusNode: kept.focusNode };
}

/** Writes the merged person to the file of the first, and deletes the files of the others. */
export async function saveMerged(book: AddressBook, [keep, ...others]: NamedNode[], quads: Quad[]) {
  await saveContact(book, keep, quads);
  for (const graph of others) await deleteContact(book, graph);
}

// Deletes the contact's file, and the files only it linked to, such as its photo.
export async function deleteContact(book: AddressBook, graph: NamedNode) {
  const files = filesLinkedIn(book, (await readGraph(book, graph)).getQuads());
  await new Promise<void>((resolve, reject) => {
    const deletion = book.store.deleteGraph(graph);
    deletion.on("end", resolve);
    deletion.on("error", reject);
  });
  await deleteUnlinkedFiles(book, files);
  reindex(book);
}
