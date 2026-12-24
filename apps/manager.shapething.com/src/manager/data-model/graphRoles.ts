import type { NamedNode, Quad } from "@rdfjs/types";
import { bestByLanguage, type BCP47, owl, rdf, sh } from "@shapething/shacl-renderer";
import { factory } from "./rdf.ts";

// The type of the dataset in its metadata (isMetadataGraph).
export const dcatDataset = factory.namedNode("http://www.w3.org/ns/dcat#Dataset");

// The type of a graph of saved queries and what is made of them, in folders.
export const visualisationGraph = factory.namedNode("http://shapething.com/VisualisationGraph");

const dctermsTitle = factory.namedNode("http://purl.org/dc/terms/title");

// A graph of a dataset and what it holds.
export type DatasetGraph = { file: NamedNode; quads: Quad[] };

export type GraphRoles = {
  // The graphs that hold a data model: an owl:Ontology or a sh:ShapesGraph. With the data model's
  // IRI: the subject it declares.
  dataModels: { file: NamedNode; iri: NamedNode; dataGraphs: NamedNode[] }[];
  // The graphs that hold data, each with the data models (by graph) its data is meant for. With the
  // graph's IRI: the subject it declares a sh:DataGraph, else the graph's own name.
  dataGraphs: { file: NamedNode; iri: NamedNode; shapesGraphs: NamedNode[] }[];
};

// The types a graph declares itself by, the ones its place in the dataset follows from.
const graphKinds = [owl("Ontology"), sh("ShapesGraph"), sh("DataGraph"), visualisationGraph];

// Whether changes to a graph's own quads can have changed the roles in the dataset: the kind it
// declares itself, or a link between the two sides. Only an rdf:type of a graph kind counts, so an
// ordinary edit - a new class is an rdf:type too - is not one of these. For a host that reads the
// roles from the dataset's files: when this says so, it has to read them again.
export function changesRoles({
  additions,
  deletions,
}: {
  additions: Quad[];
  deletions: Quad[];
}): boolean {
  const counts = (quad: Quad) =>
    quad.predicate.equals(sh("dataGraph")) ||
    quad.predicate.equals(sh("shapesGraph")) ||
    (quad.predicate.equals(rdf("type")) && graphKinds.some((kind) => quad.object.equals(kind)));
  return additions.some(counts) || deletions.some(counts);
}

const typed = (quads: Quad[], type: NamedNode) =>
  quads.find(
    (quad) =>
      quad.subject.termType === "NamedNode" &&
      quad.predicate.equals(rdf("type")) &&
      quad.object.equals(type),
  )?.subject as NamedNode | undefined;

// The subject a graph declares itself by: an owl:Ontology before a sh:ShapesGraph, as the data model
// list always named it.
const declaredModel = (quads: Quad[]) =>
  typed(quads, owl("Ontology")) ?? typed(quads, sh("ShapesGraph"));

// The subjects a graph declares itself by, which other graphs may name it by.
export const declaredNames = (quads: Quad[]): NamedNode[] =>
  [declaredModel(quads), typed(quads, sh("DataGraph")), declaredVisualisations(quads)].filter(
    (name) => name !== undefined,
  );

// The subject a graph declares a st:VisualisationGraph.
export const declaredVisualisations = (quads: Quad[]) => typed(quads, visualisationGraph);

// Whether a graph is the dataset's metadata: it describes the dataset itself, by its base IRI, as a
// dcat:Dataset. Any other dcat:Dataset is data, such as in a graph that holds a catalogue, and a graph
// that declares itself a data model or a data graph is that.
export const isMetadataGraph = (quads: Quad[], baseIri: string): boolean =>
  declaredNames(quads).length === 0 &&
  quads.some(
    ({ subject, predicate, object }) =>
      subject.value === baseIri && predicate.equals(rdf("type")) && object.equals(dcatDataset),
  );

// What the metadata calls the dataset: its dcterms:title, which is no label predicate elsewhere.
export const datasetTitle = (
  quads: Quad[],
  dataset: NamedNode,
  languages: BCP47[],
): string | undefined =>
  bestByLanguage(
    quads
      .filter(({ subject, predicate }) => subject.equals(dataset) && predicate.equals(dctermsTitle))
      .map(({ object }) => object),
    languages,
  )?.value;

// The role of each graph in a dataset (SHACL 1.2). A data graph is linked to the shapes graph that
// validates it from either side: the shapes graph names it with sh:dataGraph, or it names the
// shapes graph with sh:shapesGraph. A graph is a data graph when it is typed sh:DataGraph, links
// itself to a shapes graph, or is linked to by one; it stays a data model too only when it is typed
// sh:ShapesGraph itself. A graph is named in a link by its own name or by the subject it declares,
// and a link only counts from the graph it is about: its subject names the graph it is in. A graph
// that declares no data-model type and is no data graph keeps no role: it is not a data model by
// default.
export function graphRoles(graphs: DatasetGraph[]): GraphRoles {
  const declared = graphs.map(({ file, quads }) => ({
    file,
    quads,
    model: declaredModel(quads),
    data: typed(quads, sh("DataGraph")),
  }));

  const byName = new Map<string, NamedNode>();
  for (const { file, model, data } of declared) {
    byName.set(file.value, file);
    if (model) byName.set(model.value, file);
    if (data) byName.set(data.value, file);
  }

  // shapes graph file → data graph files.
  const links: [NamedNode, NamedNode][] = [];
  const isData = new Set<string>();
  for (const { file, quads, model, data } of declared) {
    if (data) isData.add(file.value);
    const names = new Set([file.value, model?.value, data?.value]);
    for (const quad of quads) {
      if (!names.has(quad.subject.value) || quad.object.termType !== "NamedNode") continue;
      const other = byName.get(quad.object.value);
      if (quad.predicate.equals(sh("shapesGraph"))) {
        isData.add(file.value);
        if (other && !other.equals(file)) links.push([other, file]);
      } else if (quad.predicate.equals(sh("dataGraph"))) {
        if (other && !other.equals(file)) {
          isData.add(other.value);
          links.push([file, other]);
        }
      }
    }
  }

  const linked = (side: 0 | 1, file: NamedNode) => {
    const found = new Map<string, NamedNode>();
    for (const link of links) {
      if (link[side].equals(file)) found.set(link[1 - side]!.value, link[1 - side]!);
    }
    return [...found.values()];
  };

  const dataModels: GraphRoles["dataModels"] = [];
  const dataGraphs: GraphRoles["dataGraphs"] = [];
  for (const { file, quads, model, data } of declared) {
    const isShapesGraph = !!model && !!typed(quads, sh("ShapesGraph"));
    if (isData.has(file.value)) {
      // A graph that is a shapes graph as well holds both sides at once: the shapes that describe
      // its data are its own, so it is its own shapes graph.
      const own = isShapesGraph ? [file] : [];
      dataGraphs.push({ file, iri: data ?? file, shapesGraphs: [...own, ...linked(1, file)] });
    }
    // Only a graph that declares itself a data model is one: a graph that declares no type, and is
    // no data graph, keeps no role rather than being shown as a data model.
    if (model && (!isData.has(file.value) || isShapesGraph)) {
      dataModels.push({ file, iri: model, dataGraphs: linked(0, file) });
    }
  }
  return { dataModels, dataGraphs };
}
