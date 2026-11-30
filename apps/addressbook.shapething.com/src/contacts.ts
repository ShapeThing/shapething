import type { Literal, NamedNode, Source, Term } from "@rdfjs/types";
import { select } from "@shapething/shacl-renderer";
import { DataFactory } from "rdf-data-factory";
import { RdfStore } from "rdf-stores";
import contactsQuery from "./queries/contacts.rq";
import searchQuery from "./queries/search.rq";

const factory = new DataFactory();

export type ContactRow = {
  graph: NamedNode;
  contact: NamedNode;
  labelPath?: NamedNode;
  labelOrder?: Term;
  label?: Literal;
  familyName?: Literal;
  givenName?: Literal;
  tag?: Literal;
};

export type ContactListItem = {
  // The contact's graph: its file in the folder.
  graph: NamedNode;
  contact: NamedNode;
  // The values of its shui:LabelRole properties, by their sh:order and joined by a space: its first
  // and last name. Its IRI's last part when it has none.
  label: string;
  // What these items are sorted by: "Lovelace, Ada", its label when it has neither.
  sortName: string;
  // Its tags (schema:keywords), by name: what the list is filtered by.
  tags: string[];
};

const lastPart = (iri: string) =>
  decodeURIComponent(iri.split(/[/#]/).filter(Boolean).pop() ?? iri);

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

// Tags are the same tag whatever their case: "Family" is "family".
export const tagKey = (tag: string) => tag.trim().normalize("NFC").toLocaleLowerCase();

export const hasTag = (item: ContactListItem, tag: string) =>
  item.tags.some((own) => tagKey(own) === tagKey(tag));

// Adds `value` to `values`, unless it is empty or in it already, in any case.
const addOnce = (values: string[], value: string | undefined) => {
  const trimmed = value?.trim();
  if (trimmed && !values.some((own) => tagKey(own) === tagKey(trimmed))) values.push(trimmed);
};

// A last name without the lowercase words before it, as an address book sorts it: "van Gogh" is
// sorted as "Gogh", "de la Cruz" as "Cruz".
const withoutPrefix = (familyName: string) =>
  familyName.replace(/^(?:\p{Ll}+['’]?\s+)+(?=\S)/u, "") || familyName;

/**
 * One item per contact, sorted by last name and then first name, with its label and tags. A contact
 * comes back in a row per label part, tag and text matching a search: of a label property with more
 * than one value, its first is kept.
 */
export function toListItems(rows: ContactRow[]): ContactListItem[] {
  type Collected = Omit<ContactListItem, "label" | "sortName"> & {
    // By label property: its sh:order and its value.
    labelParts: Map<string, { order: number; text: string }>;
    familyName?: string;
    givenName?: string;
  };
  const items = new Map<string, Collected>();
  for (const row of rows) {
    const { graph, contact, labelPath, labelOrder, label, tag } = row;
    const key = `${graph.value} ${contact.value}`;
    let item = items.get(key);
    if (!item) {
      item = { graph, contact, labelParts: new Map(), tags: [] };
      items.set(key, item);
    }
    const text = label?.value.trim();
    if (labelPath && text && !item.labelParts.has(labelPath.value)) {
      const order = Number(labelOrder?.value);
      item.labelParts.set(labelPath.value, { order: Number.isNaN(order) ? 0 : order, text });
    }
    item.familyName ??= row.familyName?.value.trim() || undefined;
    item.givenName ??= row.givenName?.value.trim() || undefined;
    addOnce(item.tags, tag?.value);
  }
  const listItems = [...items.values()].map(
    ({ labelParts, familyName, givenName, ...item }): ContactListItem => {
      const label =
        [...labelParts.values()]
          .sort((a, b) => a.order - b.order)
          .map(({ text }) => text)
          .join(" ") || lastPart(item.contact.value);
      item.tags.sort(collator.compare);
      return {
        ...item,
        label,
        sortName:
          [familyName && withoutPrefix(familyName), givenName].filter(Boolean).join(", ") || label,
      };
    },
  );
  return listItems.sort(
    (a, b) =>
      collator.compare(a.sortName, b.sortName) ||
      collator.compare(a.label, b.label) ||
      a.graph.value.localeCompare(b.graph.value),
  );
}

export type TagCount = { tag: string; count: number };

/** Every tag in the list, by name, with how many people have it. */
export function tagCounts(items: ContactListItem[]): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const item of items) {
    for (const tag of item.tags) {
      const count = counts.get(tagKey(tag)) ?? { tag, count: 0 };
      count.count++;
      counts.set(tagKey(tag), count);
    }
  }
  return [...counts.values()].sort((a, b) => collator.compare(a.tag, b.tag));
}

// A tag in the filter: only the people with it are shown, or only the people without it.
export type TagRule = { tag: string; mode: "only" | "not" };

// The people who follow every one of the rules.
export const withTags = (items: ContactListItem[], rules: TagRule[]) =>
  items.filter((item) => rules.every(({ tag, mode }) => hasTag(item, tag) === (mode === "only")));

// Every contact in the folder.
const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const SH = "http://www.w3.org/ns/shacl#";

/**
 * A filter shape for the renderer's list that keeps only `contacts`: its sh:in. The list stays
 * the renderer's; who is in it after a search or a tag filter is the app's to say.
 */
export function onlyThese(contacts: NamedNode[]): RdfStore {
  const store = RdfStore.createDefault();
  const shape = factory.namedNode("urn:addressbook:shown");
  store.addQuad(
    factory.quad(shape, factory.namedNode(`${RDF}type`), factory.namedNode(`${SH}NodeShape`)),
  );
  let list: NamedNode | ReturnType<typeof factory.blankNode> = factory.namedNode(`${RDF}nil`);
  for (const contact of [...contacts].reverse()) {
    const cell = factory.blankNode();
    store.addQuad(factory.quad(cell, factory.namedNode(`${RDF}first`), contact));
    store.addQuad(factory.quad(cell, factory.namedNode(`${RDF}rest`), list));
    list = cell;
  }
  store.addQuad(factory.quad(shape, factory.namedNode(`${SH}in`), list));
  return store;
}

export async function listContacts(store: Source): Promise<ContactListItem[]> {
  return toListItems(await select(contactsQuery, store));
}

// The contacts with text that matches `text`. `store` answers the search, a TextStore.
export async function searchContacts(store: Source, text: string): Promise<ContactListItem[]> {
  return toListItems(await select(searchQuery, store, { search: factory.literal(text) }));
}
