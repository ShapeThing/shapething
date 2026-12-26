import { getIndentUnit, indentService, matchBrackets } from "@codemirror/language";
import { countColumn, EditorState, type Extension, type Line } from "@codemirror/state";

// What brackets do not count in: IRIs, texts and comments.
const noBrackets = /<[^\s<>]*>|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|#.*/g;

// Whether a bracket is still open at the end of `text`. One closed at its start, as in `} UNION {`, was
// opened on a line before it.
function leavesOpen(text: string) {
  let depth = 0;
  for (const [bracket] of text.replace(noBrackets, "").matchAll(/[{}()[\]]/g)) {
    depth = "{([".includes(bracket) ? depth + 1 : Math.max(0, depth - 1);
  }
  return depth > 0;
}

/**
 * The indentation of a line, which the grammar does not give: that of the line before it, one deeper after
 * an open bracket. A closing bracket goes back to the line of its opening one, also when it is typed.
 */
export const indentation: Extension = [
  indentService.of((context, pos) => {
    const { state } = context;
    const { doc } = state;
    const columnOf = ({ text }: Line) => countColumn(/^\s*/.exec(text)![0], state.tabSize);

    const after = context.textAfterPos(pos);
    if (/^\s*[})\]]/.test(after)) {
      const match = matchBrackets(state, pos + after.search(/\S/) + 1, -1);
      if (match?.matched && match.end) return columnOf(doc.lineAt(match.end.from));
    }

    let line = doc.lineAt(pos);
    let before = line.text.slice(0, pos - line.from);
    if (!before.trim()) {
      // Enter before the text of a line, or on an empty one, keeps to where that line is.
      if (context.simulatedBreak === pos) return columnOf(line);
      do {
        if (line.number === 1) return 0;
        line = doc.line(line.number - 1);
      } while (!line.text.trim());
      before = line.text;
    }
    return columnOf(line) + (leavesOpen(before) ? getIndentUnit(state) : 0);
  }),
  EditorState.languageData.of(() => [{ indentOnInput: /^\s*[})\]]$/ }]),
];
