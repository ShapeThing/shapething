import { peopleCount } from "./common.tsx";
import { type TagCount, tagKey, type TagRule } from "../contacts.ts";

// What a click on a tag does: off, then only the people with it, then only the ones without it.
const NEXT_MODE = { off: "only", only: "not", not: "off" } as const;
const MODE_TEXT = {
  off: "",
  only: "showing only these",
  not: "leaving these out",
} as const;
// The tags in the list, each to show only the people with it or to leave them out.
export function TagFilter({
  tags,
  rules,
  onChange,
}: {
  tags: TagCount[];
  rules: TagRule[];
  onChange: (rules: TagRule[]) => void;
}) {
  if (tags.length === 0) return null;
  const modeOf = (tag: string) =>
    rules.find((rule) => tagKey(rule.tag) === tagKey(tag))?.mode ?? "off";
  // A tag in the filter that nobody has any more stays, so it can be turned off.
  const shown = [
    ...tags,
    ...rules
      .filter(({ tag }) => !tags.some((count) => tagKey(count.tag) === tagKey(tag)))
      .map(({ tag }) => ({ tag, count: 0 })),
  ];
  const cycle = (tag: string) => {
    const next = NEXT_MODE[modeOf(tag)];
    const others = rules.filter((rule) => tagKey(rule.tag) !== tagKey(tag));
    // A tag keeps its place in the filter as it goes from only to not.
    const at = rules.findIndex((rule) => tagKey(rule.tag) === tagKey(tag));
    if (next === "off") onChange(others);
    else if (at === -1) onChange([...rules, { tag, mode: next }]);
    else onChange(rules.map((rule, index) => (index === at ? { tag, mode: next } : rule)));
  };

  return (
    <div className="tag-filter" role="group" aria-label="Filter by tag">
      {shown.map(({ tag, count }) => {
        const mode = modeOf(tag);
        return (
          <button
            key={tagKey(tag)}
            type="button"
            className="tag"
            data-mode={mode}
            title={
              mode === "off"
                ? "Show only the people with this tag"
                : mode === "only"
                  ? "Leave out the people with this tag"
                  : "Stop filtering by this tag"
            }
            onClick={() => cycle(tag)}
          >
            {mode === "not" && (
              <span className="tag__not" aria-hidden="true">
                not
              </span>
            )}
            <span className="tag__name">{tag}</span>
            <span className="tag__count" aria-label={`, ${peopleCount(count)}`}>
              {count}
            </span>
            {mode !== "off" && <span className="visually-hidden">, {MODE_TEXT[mode]}</span>}
          </button>
        );
      })}
      {rules.length > 0 ? (
        <button type="button" className="button button--quiet" onClick={() => onChange([])}>
          Show everyone
        </button>
      ) : (
        <span className="tag-filter__hint">
          Click a tag to show only those, twice to leave them out.
        </span>
      )}
    </div>
  );
}
