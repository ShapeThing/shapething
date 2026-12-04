import { getCollection, type CollectionEntry } from "astro:content";
import type { Package } from "./packages";

export type Doc = {
  // The page in the URL: 01-install.md is /packages/{directory}/docs/install, index.md is the
  // docs page itself.
  slug?: string;
  title: string;
  entry: CollectionEntry<"docs">;
};

// The doc pages of a package in the order of their file names, index.md first.
export async function getDocs(pkg: Package): Promise<Doc[]> {
  const prefix = `${pkg.directory}/docs/`;
  const entries = await getCollection("docs", ({ id }) => id.startsWith(prefix));
  return entries
    .map((entry) => {
      const file = entry.id.slice(prefix.length);
      return {
        file,
        slug: file === "index" ? undefined : file.replace(/^\d+-/, ""),
        title: entry.data.title,
        entry,
      };
    })
    .sort((a, b) =>
      a.file === "index" ? -1 : b.file === "index" ? 1 : a.file.localeCompare(b.file),
    )
    .map(({ slug, title, entry }) => ({ slug, title, entry }));
}
