import { syntaxTree } from "@codemirror/language";
import { hoverTooltip } from "@codemirror/view";
import { dictionary } from "./dictionary.ts";

/** A keyword's description, example and documentation link, on hover. */
export const keywordHover = hoverTooltip((view, pos, side) => {
  const name = syntaxTree(view.state).cursorAt(pos).type.name;
  if (!Object.hasOwn(dictionary, name)) return null;
  const entry = dictionary[name as keyof typeof dictionary];

  const { from, to, text } = view.state.doc.lineAt(pos);
  let start = pos;
  let end = pos;
  while (start > from && /\w/.test(text[start - from - 1]!)) start--;
  while (end < to && /\w/.test(text[end - from]!)) end++;
  if ((start === pos && side < 0) || (end === pos && side > 0)) return null;

  return {
    pos: start,
    end,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "st-sparql-editor__hover";
      const type = dom.appendChild(document.createElement("span"));
      type.className = "st-sparql-editor__hover-type";
      type.textContent = entry.type;
      dom.appendChild(document.createElement("p")).textContent = entry.description;
      dom.appendChild(document.createElement("pre")).textContent = entry.example;
      const link = dom.appendChild(document.createElement("a"));
      link.href = entry.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `${name} documentation`;
      return { dom };
    },
  };
});
