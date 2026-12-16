import namespace from "@rdfjs/namespace";
import type { NamespaceBuilder } from "@rdfjs/namespace";
import type * as RDF from "@rdfjs/types";
import { Index } from "flexsearch";
import type { IndexOptions } from "flexsearch";
import { RdfStore } from "rdf-stores";
/** @ts-expect-error readable-stream ships no type declarations */
import { Readable } from "readable-stream";

const tsst: NamespaceBuilder<string> = namespace("https://textstore.shapething.com/");
/**
 * The default IRI to use for searching with TextStore
 */
export const defaultSearchTerm: RDF.NamedNode = tsst("search");

type TextStoreOptions = {
  /**
   * The store to wrap, for example an RdfStore or a LocalStore. Defaults to an empty RdfStore.
   */
  store?: RDF.Source;
  indexOptions?: IndexOptions;
  searchTerm?: RDF.NamedNode;
};

const streamToArray = <T>(stream: RDF.Stream<T & RDF.Quad>): Promise<RDF.Quad[]> =>
  new Promise((resolve, reject) => {
    const quads: RDF.Quad[] = [];
    stream.on("data", (quad: RDF.Quad) => quads.push(quad));
    stream.on("end", () => resolve(quads));
    stream.on("error", reject);
  });

const literalKey = (literal: RDF.Literal) =>
  `${literal.value}\u0000${literal.language}\u0000${literal.datatype.value}`;

const termKey = (term: RDF.Term): string =>
  term.termType === "Literal"
    ? `Literal\u0000${literalKey(term)}`
    : `${term.termType}\u0000${term.value}`;

const INDEX_SLICE_MS = 8;

// Back to the event loop, so input and rendering go first: scheduler.yield() where there is one.
const yieldToThread = (): Promise<void> => {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve));
};

type QuadTermName = "subject" | "predicate" | "object" | "graph";

/**
 * A stream of term combinations, Comunica accepts any stream or async iterator.
 */
type TermsStream =
  | AsyncIterable<RDF.Term[]>
  | { on: (event: string, listener: (...args: never[]) => void) => unknown };

type QuadPattern = [
  subject?: RDF.Term | null,
  predicate?: RDF.Term | null,
  object?: RDF.Term | null,
  graph?: RDF.Term | null,
];

/**
 * Optional capabilities of the wrapped store, such as an RdfStore or a LocalStore has.
 */
type StoreCapabilities = {
  addQuad?: (quad: RDF.Quad) => unknown;
  removeQuad?: (quad: RDF.Quad) => unknown;
  getQuads?: (...pattern: QuadPattern) => RDF.Quad[];
  countQuads?: (...pattern: QuadPattern) => number;
  features?: { indexDistinctTerms?: boolean };
  countDistinctTerms?: (termNames: QuadTermName[], filters?: (RDF.Term | undefined)[]) => number;
  matchDistinctTerms?: (
    termNames: QuadTermName[],
    filters?: (RDF.Term | undefined)[],
  ) => TermsStream;
};

/**
 * Wraps another store and adds fuzzy text search over its literals.
 * Matching with the search term as predicate and the search text as object returns the quads that have a matching literal as object.
 */
export class TextStore implements RDF.Source {
  #store: RDF.Source & StoreCapabilities;
  #searchTerm: RDF.NamedNode;
  #indexOptions: IndexOptions;
  #textIndex!: Index;
  #literals = new Map<number, RDF.Literal>();
  #literalIds = new Map<string, number>();
  #nextLiteralId = 0;
  #indexing?: Promise<void>;

  constructor(options: TextStoreOptions = {}) {
    this.#store = options.store ?? RdfStore.createDefault();
    this.#searchTerm = options.searchTerm ?? defaultSearchTerm;
    this.#indexOptions = { tokenize: "full", ...options.indexOptions };
    this.#resetIndex();
  }

  /**
   * (Re)builds the text index from all literals in the wrapped store.
   * Call this when the wrapped store was changed without going through this TextStore.
   */
  reindex(): Promise<void> {
    this.#indexing = (async () => {
      const quads = await streamToArray(this.#store.match());
      this.#resetIndex();
      // In slices of a few milliseconds, handing the thread back in between: indexing a large
      // store takes seconds, and the page should stay responsive meanwhile.
      let sliceStart = performance.now();
      for (const quad of quads) {
        this.#indexLiteral(quad.object);
        if (performance.now() - sliceStart > INDEX_SLICE_MS) {
          await yieldToThread();
          sliceStart = performance.now();
        }
      }
    })();
    return this.#indexing;
  }

  /**
   * Adds a quad to the wrapped store, only possible when the wrapped store supports it.
   */
  addQuad(quad: RDF.Quad): this {
    if (!this.#store.addQuad) throw new Error("The wrapped store does not support adding quads");
    this.#store.addQuad(quad);
    this.#indexLiteral(quad.object);
    return this;
  }

  /**
   * Deletes a quad from the wrapped store, only possible when the wrapped store supports it.
   */
  removeQuad(quad: RDF.Quad): this {
    if (!this.#store.removeQuad)
      throw new Error("The wrapped store does not support removing quads");
    this.#store.removeQuad(quad);
    // Without countQuads we can not tell if the literal is still used, keeping it in the index is harmless.
    if (
      quad.object.termType === "Literal" &&
      this.#store.countQuads?.(null, null, quad.object, null) === 0
    ) {
      const key = literalKey(quad.object);
      const id = this.#literalIds.get(key);
      if (id !== undefined) {
        this.#textIndex.remove(id);
        this.#literals.delete(id);
        this.#literalIds.delete(key);
      }
    }
    return this;
  }

  countQuads(...pattern: QuadPattern): number {
    const predicate = pattern[1];
    if (predicate && this.#searchTerm.equals(predicate)) return this.#literals.size || 1;
    return this.#store.countQuads?.(...pattern) ?? 1;
  }

  /**
   * Tells Comunica that SELECT DISTINCT queries over one pattern can be answered by the wrapped store,
   * such as LocalStore listing its graphs from the file names. Only when the wrapped store can.
   */
  get features(): { indexDistinctTerms: boolean } {
    return {
      indexDistinctTerms: Boolean(
        this.#store.features?.indexDistinctTerms && this.#store.matchDistinctTerms,
      ),
    };
  }

  countDistinctTerms(termNames: QuadTermName[], filters: (RDF.Term | undefined)[] = []): number {
    if (this.#isSearch(filters[1], filters[2])) return this.#literals.size || 1;
    return this.#store.countDistinctTerms?.(termNames, filters) ?? 1;
  }

  /**
   * Forwarded to the wrapped store, a search is answered from the text index.
   */
  matchDistinctTerms(
    termNames: QuadTermName[],
    filters: (RDF.Term | undefined)[] = [],
  ): TermsStream {
    if (!this.#isSearch(filters[1], filters[2]) && this.#store.matchDistinctTerms)
      return this.#store.matchDistinctTerms(termNames, filters);

    const stream = new Readable({ objectMode: true, read() {} });
    (async () => {
      try {
        const [subject, predicate, object, graph] = filters;
        const quads = await streamToArray(this.match(subject, predicate, object, graph));
        const seen = new Set<string>();
        for (const quad of quads) {
          const terms = termNames.map((termName) => quad[termName]);
          const key = terms.map(termKey).join(" ");
          if (seen.has(key)) continue;
          seen.add(key);
          stream.push(terms);
        }
        stream.push(null);
      } catch (error) {
        stream.destroy(error);
      }
    })();
    return stream;
  }

  #isSearch(predicate?: RDF.Term | null, object?: RDF.Term | null) {
    return Boolean(predicate?.equals(this.#searchTerm) && object?.value);
  }

  match(
    subject?: RDF.Term | null,
    predicate?: RDF.Term | null,
    object?: RDF.Term | null,
    graph?: RDF.Term | null,
  ): RDF.Stream<RDF.Quad> {
    const search = predicate?.equals(this.#searchTerm) ? object?.value : undefined;
    if (!search) return this.#store.match(subject, predicate, object, graph);

    const stream = new Readable({ objectMode: true, read() {} });

    (async () => {
      try {
        if (!this.#indexing) await this.reindex();
        await this.#indexing;

        // Every match: FlexSearch stops at 100 by default.
        const literalIds = this.#textIndex.search(search, {
          limit: Math.max(1, this.#literals.size),
        }) as number[];
        for (const literalId of literalIds) {
          const literal = this.#literals.get(literalId);
          if (!literal) continue;
          // A store that can answer at once (an RdfStore) does, instead of a stream per literal:
          // a short search text matches thousands of them.
          const quads = this.#store.getQuads
            ? this.#store.getQuads(subject, null, literal, graph)
            : await streamToArray(this.#store.match(subject, null, literal, graph));
          for (const quad of quads) stream.push(quad);
        }
        stream.push(null);
      } catch (error) {
        stream.destroy(error);
      }
    })();

    return stream;
  }

  #resetIndex() {
    this.#textIndex = new Index(this.#indexOptions);
    this.#literals.clear();
    this.#literalIds.clear();
  }

  #indexLiteral(term: RDF.Term) {
    if (term.termType !== "Literal") return;
    const key = literalKey(term);
    if (this.#literalIds.has(key)) return;
    const id = this.#nextLiteralId++;
    this.#literalIds.set(key, id);
    this.#literals.set(id, term);
    this.#textIndex.add(id, term.value);
  }
}
