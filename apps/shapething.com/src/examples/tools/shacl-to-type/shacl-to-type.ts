import { shaclToType } from "@shapething/shacl-renderer/tools";

export default async function example() {
  // A Map from the name of each node shape to its type.
  const types = await shaclToType({ shapesGraph: new URL("./shapes.ttl", import.meta.url) });
  return [...types.values()].map((type) => type.trim()).join("\n\n");
}
