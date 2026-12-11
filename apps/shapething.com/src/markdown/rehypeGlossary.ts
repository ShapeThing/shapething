// A link to the glossary in Markdown, [resource](https://shapething.com/glossary#resource), becomes
// a term like <Term id="resource">: hovering or focusing shows its description, clicking goes to
// the glossary. The full URL keeps the link working where the Markdown is read elsewhere, such as
// on GitHub and npm.
import { glossary, type GlossaryId } from "../data/glossary";

type Node = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
  value?: string;
};

const glossaryLink = /^(?:https:\/\/shapething\.com)?\/glossary#(.+)$/;

const element = (tagName: string, properties: Record<string, unknown>, children: Node[]): Node => ({
  type: "element",
  tagName,
  properties,
  children,
});

export default function rehypeGlossary() {
  return (tree: Node) => {
    let count = 0;
    const visit = (node: Node) => {
      node.children = node.children?.map((child) => {
        const id =
          child.tagName === "a" && String(child.properties?.href ?? "").match(glossaryLink)?.[1];
        if (!id) {
          visit(child);
          return child;
        }
        const entry = glossary[id as GlossaryId];
        if (!entry) throw new Error(`Unknown glossary term in a link: ${id}`);
        const tooltipId = `term-${id}-${++count}`;
        return element("span", { className: ["term"] }, [
          element(
            "a",
            { className: ["term__link"], href: `/glossary#${id}`, ariaDescribedBy: tooltipId },
            child.children ?? [],
          ),
          element("span", { className: ["term__tooltip"], role: "tooltip", id: tooltipId }, [
            element("strong", {}, [{ type: "text", value: entry.term }]),
            { type: "text", value: ` ${entry.description}` },
          ]),
        ]);
      });
    };
    visit(tree);
  };
}
