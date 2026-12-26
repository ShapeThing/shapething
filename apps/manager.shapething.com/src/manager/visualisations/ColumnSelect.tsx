import { Localized } from "@fluent/react";
import { localName } from "@shapething/shacl-renderer";
import { SUBJECT } from "./constructTable.ts";
import type { QueryColumn } from "./queryColumns.ts";
import { columnName } from "./resultTerms.tsx";
import { SelectBox } from "./SeriesEditor.tsx";

// Which column of a query goes somewhere.
export function ColumnSelect({
  id,
  describedBy,
  columns,
  offered = columns ?? [],
  isRunning,
  prefixes,
  value,
  required,
  isInvalid,
  onPick,
}: {
  id: string;
  describedBy?: string;
  // Undefined until the query has run, and when it failed.
  columns: QueryColumn[] | undefined;
  // Those of them to choose from, when that is not all.
  offered?: QueryColumn[];
  isRunning: boolean;
  prefixes: Record<string, string>;
  value: string | undefined;
  required: boolean;
  isInvalid: boolean;
  onPick: (column: string | undefined) => void;
}) {
  const isGone = columns !== undefined && value && !offered.some(({ name }) => name === value);
  return (
    <SelectBox>
      <select
        id={id}
        className="st-select"
        aria-describedby={describedBy}
        aria-invalid={isInvalid || undefined}
        value={value ?? ""}
        disabled={!columns}
        onChange={({ target }) => onPick(target.value || undefined)}
      >
        {(!required || !value) && (
          <Localized
            id={
              isRunning
                ? "query-running"
                : required
                  ? "visualisation-pick-column"
                  : "visualisation-no-column"
            }
          >
            <option value="" />
          </Localized>
        )}
        {value && (!columns || isGone) && (
          <Localized
            id={isGone ? "visualisation-column-gone" : "visualisation-column"}
            vars={{ column: columnName(value, prefixes) }}
          >
            <option value={value} />
          </Localized>
        )}
        {offered.map((column) => (
          <ColumnOption key={column.name} column={column} prefixes={prefixes} />
        ))}
      </select>
    </SelectBox>
  );
}

// A column by its name, with a value of it: what a name such as ?x stands for shows from that.
function ColumnOption({
  column: { name, values },
  prefixes,
}: {
  column: QueryColumn;
  prefixes: Record<string, string>;
}) {
  const [value] = values;
  const example =
    value?.termType === "NamedNode"
      ? (localName(value) ?? value.value)
      : // What a node without a name is called says nothing.
        value?.termType === "BlankNode"
        ? undefined
        : value?.value;
  const short = example && example.length > 40 ? `${example.slice(0, 39)}…` : example;
  return (
    <Localized
      id={name === SUBJECT ? "visualisation-column-subject" : "visualisation-column-example"}
      vars={{ column: columnName(name, prefixes), example: short ?? "–" }}
    >
      <option value={name} />
    </Localized>
  );
}
