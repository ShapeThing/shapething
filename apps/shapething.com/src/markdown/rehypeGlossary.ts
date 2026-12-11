// A link to the glossary in Markdown, [resource](https://shapething.com/documentation/glossary#resource), becomes
// a term like <Term id="resource">: hovering or focusing shows its description, clicking goes to
// the glossary. The full URL keeps the link working where the Markdown is read elsewhere, such as
// on GitHub and npm.
//
// A prefixed name in inline code, such as `sh:datatype`, becomes a term too when its prefix is one
// of the namespaces of @shapething/shacl-renderer (src/data/namespaces.ts): hovering shows the full
// IRI and the description of the namespace, clicking goes to the namespace in the glossary. Code
// blocks and code that is already a link are left alone.
import { glossary, type GlossaryId } from "../data/glossary";
import { expandPrefixedName, namespaceId, namespaces } from "../data/namespaces";

type Node = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
  value?: string;
};

const glossaryLink = /^(?:https:\/\/shapething\.com)?\/documentation\/glossary#(.+)$/;

const element = (tagName: string, properties: Record<string, unknown>, children: Node[]): Node => ({
  type: "element",
  tagName,
  properties,
  children,
});

const text = (value: string): Node => ({ type: "text", value });

const textOf = (node: Node): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

export default function rehypeGlossary() {
  return (tree: Node) => {
    let count = 0;

    const term = (id: string, children: Node[], tooltip: Node[]) => {
      const tooltipId = `term-${id}-${++count}`;
      return element("span", { className: ["term"] }, [
        element(
          "a",
          {
            className: ["term__link"],
            href: `/documentation/glossary#${id}`,
            ariaDescribedBy: tooltipId,
            interestfor: tooltipId,
          },
          children,
        ),
        // The tooltip is left out of the search index, the term itself is in it.
        element(
          "span",
          {
            className: ["term__tooltip"],
            role: "tooltip",
            popover: "hint",
            id: tooltipId,
            dataPagefindIgnore: "",
          },
          tooltip,
        ),
      ]);
    };

    const namespaceTooltip = (iri: string, name: string, description: string) => [
      element("strong", { className: ["term__iri"] }, [text(iri)]),
      element("br", {}, []),
      text(`${name}: ${description}`),
    ];

    const glossaryTerm = (id: string, children: Node[]) => {
      const entry = glossary[id as GlossaryId];
      if (entry) {
        return term(id, children, [
          element("strong", {}, [text(entry.term)]),
          text(` ${entry.description}`),
        ]);
      }
      const namespace = namespaces.find((namespace) => namespaceId(namespace.prefix) === id);
      if (namespace) {
        return term(
          id,
          children,
          namespaceTooltip(namespace.iri, namespace.name, namespace.description),
        );
      }
      throw new Error(`Unknown glossary term in a link: ${id}`);
    };

    const visit = (node: Node, inLinkOrPre: boolean) => {
      node.children = node.children?.map((child) => {
        if (child.tagName === "a") {
          const id = String(child.properties?.href ?? "").match(glossaryLink)?.[1];
          if (id) return glossaryTerm(id, child.children ?? []);
        }

        if (child.tagName === "code" && !inLinkOrPre) {
          const expanded = expandPrefixedName(textOf(child));
          if (expanded) {
            const { namespace, iri } = expanded;
            return term(
              namespaceId(namespace.prefix),
              [child],
              namespaceTooltip(iri, namespace.name, namespace.description),
            );
          }
        }

        visit(child, inLinkOrPre || child.tagName === "a" || child.tagName === "pre");
        return child;
      });
    };
    visit(tree, false);
  };
}
