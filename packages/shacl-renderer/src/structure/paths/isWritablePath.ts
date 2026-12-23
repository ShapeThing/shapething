import type { PropertyPath } from "@/structure/paths/parsePropertyPath.ts";

// Only the path shapes insertPropertyPath/replacePropertyPath can write through - see their docs.
export function isWritablePath(path: PropertyPath): boolean {
  switch (path.type) {
    case "predicate":
      return true;
    case "inverse":
      return isWritablePath(path.path);
    case "sequence":
      return path.items.every(isWritablePath);
    default:
      return false;
  }
}
