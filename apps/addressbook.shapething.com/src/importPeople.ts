// Adding people from elsewhere, such as a vCard file (see vcard.ts): who gets added, the triples
// they're written as (see addressbook.shapething.com.ttl for the properties), and what to say about it.

import type { NamedNode, Quad, Quad_Subject } from "@rdfjs/types";
import { DataFactory } from "rdf-data-factory";

const factory = new DataFactory();
const schema = (name: string) => factory.namedNode(`https://schema.org/${name}`);
const xsd = (name: string) => factory.namedNode(`http://www.w3.org/2001/XMLSchema#${name}`);
const RDF_TYPE = factory.namedNode("http://www.w3.org/1999/02/22-rdf-syntax-ns#type");

export type ImportedAddress = {
  postOfficeBox?: string;
  street?: string;
  postalCode?: string;
  locality?: string;
  region?: string;
  country?: string;
};

// A contact as it comes in. Everything is optional: a contact file may hold anything or nothing.
export type ImportedContact = {
  // The name as shown (vCard FN): split into a first and last name when the contact has neither.
  name?: string;
  honorificPrefix?: string;
  givenName?: string;
  additionalName?: string;
  familyName?: string;
  honorificSuffix?: string;
  nicknames?: string[];
  emails?: string[];
  telephones?: string[];
  faxNumbers?: string[];
  urls?: string[];
  addresses?: ImportedAddress[];
  organizations?: string[];
  jobTitles?: string[];
  // An xsd:date, 1985-04-12, or an xsd:gMonthDay, --04-12, when the year is not known.
  birthDate?: string;
  notes?: string[];
  tags?: string[];
  // The address of a photo: a web address, or a data: URI for one that came in the file itself,
  // which is written next to the person's file when they're added (see addPeople).
  photo?: string;
};

// A person to add: a contact with a first or last name, everything trimmed and without doubles or
// empties. `name` is how the list shows them, their first and last name: what their file is named
// after and what tells they're in the book already.
export type NewPerson = ImportedContact & { name: string };

export type ImportPlan = {
  people: NewPerson[];
  // Someone with the same name is already in the book, or earlier in the same import.
  existing: string[];
  // Without a name.
  unnamed: number;
};

const cleanText = (value: string | undefined) => value?.trim() || undefined;

const cleanList = (values: string[] | undefined) => [
  ...new Set((values ?? []).map((value) => value.trim()).filter(Boolean)),
];

const cleanAddress = (address: ImportedAddress): ImportedAddress | undefined => {
  const cleaned = Object.fromEntries(
    Object.entries(address)
      .map(([key, value]) => [key, cleanText(value)])
      .filter(([, value]) => value),
  ) as ImportedAddress;
  return Object.keys(cleaned).length ? cleaned : undefined;
};

const nameKey = (name: string) => name.normalize("NFC").toLocaleLowerCase();

/**
 * The first and last name of a contact: its own, or else its name as shown split, the last word
 * being the last name ("Ada King Lovelace" is Ada King, Lovelace). One word is a first name.
 */
export function namesOf(contact: ImportedContact): { givenName?: string; familyName?: string } {
  const givenName = cleanText(contact.givenName);
  const familyName = cleanText(contact.familyName);
  if (givenName || familyName) return { givenName, familyName };
  const words = cleanText(contact.name)?.split(/\s+/) ?? [];
  if (words.length < 2) return { givenName: words[0] };
  return { givenName: words.slice(0, -1).join(" "), familyName: words.at(-1) };
}

// As the list shows a person: their first and last name, see addressbook.shapething.com.ttl.
export const shownName = ({ givenName, familyName }: ReturnType<typeof namesOf>) =>
  [givenName, familyName].filter(Boolean).join(" ");

function cleanContact(contact: ImportedContact): NewPerson {
  const { givenName, familyName } = namesOf(contact);
  return {
    name: shownName({ givenName, familyName }),
    honorificPrefix: cleanText(contact.honorificPrefix),
    givenName,
    additionalName: cleanText(contact.additionalName),
    familyName,
    honorificSuffix: cleanText(contact.honorificSuffix),
    nicknames: cleanList(contact.nicknames),
    emails: cleanList(contact.emails),
    telephones: cleanList(contact.telephones),
    faxNumbers: cleanList(contact.faxNumbers),
    urls: cleanList(contact.urls),
    addresses: (contact.addresses ?? []).flatMap((address) => cleanAddress(address) ?? []),
    organizations: cleanList(contact.organizations),
    jobTitles: cleanList(contact.jobTitles),
    birthDate: contact.birthDate,
    notes: cleanList(contact.notes),
    tags: cleanList(contact.tags),
    photo: cleanText(contact.photo),
  };
}

/**
 * Who to add from the contacts. A contact whose name (first and last) is already in the book is
 * left out, so importing twice doesn't double anyone; one without a name is left out too.
 */
export function planImport(contacts: ImportedContact[], namesInBook: string[]): ImportPlan {
  const known = new Set(namesInBook.map(nameKey));
  const plan: ImportPlan = { people: [], existing: [], unnamed: 0 };

  for (const contact of contacts) {
    const name = shownName(namesOf(contact));
    if (!name) {
      plan.unnamed++;
      continue;
    }
    if (known.has(nameKey(name))) {
      plan.existing.push(name);
      continue;
    }
    known.add(nameKey(name));
    plan.people.push(cleanContact(contact));
  }
  return plan;
}

/**
 * The triples a person is written as, `subject` being their IRI: a schema:Person with the
 * properties of addressbook.shapething.com.ttl. An address and an organization are blank nodes of their own.
 */
export function personQuads(subject: NamedNode, person: NewPerson): Quad[] {
  const quads: Quad[] = [factory.quad(subject, RDF_TYPE, schema("Person"))];
  if (person.photo)
    quads.push(factory.quad(subject, schema("image"), factory.namedNode(person.photo)));
  const text = (node: Quad_Subject, property: string, value: string | undefined) => {
    if (value) quads.push(factory.quad(node, schema(property), factory.literal(value)));
  };

  text(subject, "honorificPrefix", person.honorificPrefix);
  text(subject, "givenName", person.givenName);
  text(subject, "additionalName", person.additionalName);
  text(subject, "familyName", person.familyName);
  text(subject, "honorificSuffix", person.honorificSuffix);
  for (const nickname of person.nicknames ?? []) text(subject, "alternateName", nickname);
  for (const email of person.emails ?? []) text(subject, "email", email);
  for (const telephone of person.telephones ?? []) text(subject, "telephone", telephone);
  for (const fax of person.faxNumbers ?? []) text(subject, "faxNumber", fax);
  for (const url of person.urls ?? []) {
    quads.push(factory.quad(subject, schema("url"), factory.namedNode(url)));
  }

  for (const address of person.addresses ?? []) {
    const node = factory.blankNode();
    quads.push(factory.quad(subject, schema("address"), node));
    text(node, "streetAddress", address.street);
    text(node, "postOfficeBoxNumber", address.postOfficeBox);
    text(node, "postalCode", address.postalCode);
    text(node, "addressLocality", address.locality);
    text(node, "addressRegion", address.region);
    text(node, "addressCountry", address.country);
  }

  for (const organization of person.organizations ?? []) {
    const node = factory.blankNode();
    quads.push(factory.quad(subject, schema("worksFor"), node));
    text(node, "name", organization);
  }
  for (const jobTitle of person.jobTitles ?? []) text(subject, "jobTitle", jobTitle);

  if (person.birthDate) {
    quads.push(
      factory.quad(
        subject,
        schema("birthDate"),
        // --MM-DD when the year is not known.
        factory.literal(
          person.birthDate,
          xsd(person.birthDate.startsWith("--") ? "gMonthDay" : "date"),
        ),
      ),
    );
  }
  for (const note of person.notes ?? []) text(subject, "description", note);
  for (const tag of person.tags ?? []) text(subject, "keywords", tag);
  return quads;
}

const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);

// What an import did, in a sentence or two.
export function importSummary({ people: added, existing, unnamed }: ImportPlan): string {
  const parts = [added.length ? `Added ${people(added.length)}.` : "No one was added."];
  if (existing.length) {
    parts.push(
      existing.length === 1
        ? `${existing[0]} is already in the book.`
        : `${existing.length} were already in the book.`,
    );
  }
  if (unnamed) {
    parts.push(`${people(unnamed)} without a name ${unnamed === 1 ? "was" : "were"} skipped.`);
  }
  return parts.join(" ");
}
