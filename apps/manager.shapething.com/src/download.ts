import { strToU8, zipSync } from "fflate";
import { fileLabel, type Dataset } from "./dataset.ts";
import { toTurtle } from "./manager/index.tsx";

// The path of a graph's file in the zip: that in the dataset, always a .ttl, and never one that leads out of
// the folder it is unpacked in or that another graph has (`taken`).
export function zipPath(label: string, taken: ReadonlySet<string>): string {
  const path =
    label
      .replace(/\.ttl$/, "")
      .split(/[/\\]+/)
      .map((part) => part.replace(/[<>:"|?*]/g, "_"))
      .filter((part) => part && !/^\.+$/.test(part))
      .join("/") || "graph";
  for (let count = 1; ; count++) {
    const name = count === 1 ? `${path}.ttl` : `${path}-${count}.ttl`;
    // Not in another case either: that is the same file on many computers.
    if (![...taken].some((other) => other.toLowerCase() === name.toLowerCase())) return name;
  }
}

// Every graph of the dataset as it is saved, each a Turtle file with the graph's own name as its base IRI:
// the name is not in the path once the files are somewhere else.
export async function zipDataset(dataset: Dataset): Promise<Uint8Array<ArrayBuffer>> {
  const files: Record<string, Uint8Array> = {};
  const taken = new Set<string>();
  for (const graph of await dataset.listGraphs()) {
    const label = fileLabel(graph, dataset);
    const [quads, prefixes] = await Promise.all([
      dataset.readGraph(graph),
      dataset.prefixes(graph),
    ]).catch((error: unknown) => {
      // Rather no zip than one that lacks a graph without a word.
      throw new Error(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    });
    const path = zipPath(label, taken);
    taken.add(path);
    files[path] = strToU8(toTurtle(quads, prefixes, graph.value));
  }
  return zipSync(files);
}

export async function downloadDataset(dataset: Dataset, name: string) {
  const url = URL.createObjectURL(
    new Blob([await zipDataset(dataset)], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[\\/<>:"|?*]+/g, "-").trim() || "dataset"}.zip`;
  link.click();
  URL.revokeObjectURL(url);
}
