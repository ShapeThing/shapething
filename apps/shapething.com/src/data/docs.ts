import { getCollection, type CollectionEntry } from "astro:content";
import type { Package } from "./packages";

export type Doc = {
  // The page in the URL: 01-install.md is /packages/{directory}/docs/install, index.md is the
  // docs page itself. A folder is a page with pages underneath: 02-usage/index.md is
  // docs/usage, 02-usage/01-graphs.md is docs/usage/graphs.
  slug?: string;
  // The slug of the page this one is underneath, for a page in a folder.
  parent?: string;
  title: string;
  entry: CollectionEntry<"docs">;
};

// The doc pages of a package in the order of their file names, each index.md before the pages
// beside it.
export async function getDocs(pkg: Package): Promise<Doc[]> {
  const prefix = `${pkg.directory}/docs/`;
  const entries = await getCollection("docs", ({ id }) => id.startsWith(prefix));
  return entries
    .map((entry) => {
      const parts = entry.id.slice(prefix.length).split("/");
      const slugParts = (parts.at(-1) === "index" ? parts.slice(0, -1) : parts).map((part) =>
        part.replace(/^\d+-/, ""),
      );
      return {
        order: parts.map((part) => (part === "index" ? "" : part)).join("/"),
        slug: slugParts.length ? slugParts.join("/") : undefined,
        parent: slugParts.length > 1 ? slugParts.slice(0, -1).join("/") : undefined,
        title: entry.data.title,
        entry,
      };
    })
    .sort((a, b) => a.order.localeCompare(b.order))
    .map(({ order: _order, ...doc }) => doc);
}
