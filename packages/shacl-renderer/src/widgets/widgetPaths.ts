import type { NamedNode } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { prefixes } from "@/helpers/namespaces.ts";

// Where a bundled widget lives says what it is: implementations/<namespace>/<category>/<Name>/.
// Shared by widgets/registry.ts and the build-time scoring precomputation
// (scoring/precompute.ts), which must name the very same widgets without importing any of them.

// e.g. "/src/widgets/implementations/shui/editors/TextFieldEditor/widget.tsx" -> "TextFieldEditor"
export function folderName(path: string): string {
  return path.split("/").at(-2)!;
}

// e.g. "/src/widgets/implementations/shui/editors/TextFieldEditor/widget.tsx" -> "editors"
export function categorySegment(path: string): string {
  return path.split("/").at(-3)!;
}

// e.g. "/src/widgets/implementations/sh/groups/PropertyGroup/widget.tsx" -> "sh"
export function namespaceSegment(path: string): string {
  return path.split("/").at(-4)!;
}

export function widgetIri(path: string): NamedNode {
  const segment = namespaceSegment(path);
  const prefix = prefixes[segment];
  if (!prefix) {
    throw new Error(
      `Unknown widget namespace "${segment}" for ${path} - add it to helpers/namespaces.ts's prefixes`,
    );
  }
  return factory.namedNode(`${prefix}${folderName(path)}`);
}
