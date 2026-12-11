import { getCollection, getEntry, type CollectionEntry } from "astro:content";
import type { Package } from "./packages";
import { widgets, type Widget } from "./widgets";

export type Doc = {
  // The page in the URL: 01-install.md is /documentation/{directory}/install. A folder is a page
  // with pages underneath: 03-props/index.md is props, 03-props/01-graphs.md is
  // props/graphs. docs/index.md itself is the package page, not one of these.
  slug: string;
  // The slug of the page this one is underneath, for a page in a folder.
  parent?: string;
  title: string;
} & (
  | { entry: CollectionEntry<"docs">; widget?: never }
  // A page of one widget of shacl-renderer, made from src/data/widgets.ts instead of a file.
  | { widget: Widget; entry?: never }
);

// The widget pages of shacl-renderer: shui:AutoCompleteEditor is
// widgets/shacl-ui/editors/auto-complete-editor, under the page of the editors of SHACL UI.
const widgetSections: Record<string, string> = {
  shui: "shacl-ui",
  st: "shapething",
  sh: "shacl-core",
};

const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

const widgetDocs = (): Doc[] =>
  widgets.map((widget) => {
    const parent = `widgets/${widgetSections[widget.prefix]}/${widget.kind}`;
    return {
      slug: `${parent}/${kebab(widget.name.split(":")[1])}`,
      parent,
      title: widget.label ?? widget.name,
      widget,
    };
  });

/** The page of a widget, such as sh:PropertyGroup. */
export const widgetSlug = (widget: Widget) =>
  widgetDocs().find((doc) => doc.widget?.name === widget.name)!.slug;

// docs/index.md of a package, shown on its page.
export const getPackageIndex = async (pkg: Package) =>
  (await getEntry("docs", `${pkg.directory}/docs/index`))!;

// The doc pages of a package in the order of their file names, each index.md of a folder before
// the pages in it.
export async function getDocs(pkg: Package): Promise<Doc[]> {
  const prefix = `${pkg.directory}/docs/`;
  const entries = await getCollection(
    "docs",
    ({ id }) => id.startsWith(prefix) && id !== `${prefix}index`,
  );
  return entries
    .map((entry) => {
      const parts = entry.id.slice(prefix.length).split("/");
      const slugParts = (parts.at(-1) === "index" ? parts.slice(0, -1) : parts).map((part) =>
        part.replace(/^\d+-/, ""),
      );
      return {
        order: parts.map((part) => (part === "index" ? "" : part)).join("/"),
        slug: slugParts.join("/"),
        parent: slugParts.length > 1 ? slugParts.slice(0, -1).join("/") : undefined,
        title: entry.data.title,
        entry,
      };
    })
    .sort((a, b) => a.order.localeCompare(b.order))
    .map(({ order: _order, ...doc }): Doc => doc)
    .concat(pkg.directory === "shacl-renderer" ? widgetDocs() : []);
}
