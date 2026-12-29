import { Localized } from "@fluent/react";
import { Fragment, type ReactNode } from "react";

// One thing that describes a resource: a class it is an instance of, or a shape that matches it.
export type Detail = {
  key: string;
  kind: "class" | "shape";
  label: string;
  // Its own chip, which links to its page.
  chip: ReactNode;
};

const kinds = [
  { kind: "class", message: "described-by-knowledge" },
  { kind: "shape", message: "described-by-shapes" },
] as const;

// A class of a resource and the shapes that match it, when they have the same name: one chip with their
// marks and that name. Each of them, with its link, is in a tooltip while the pointer or the focus is on
// the chip (layout.css). A button, so a tap opens it too.
export function DescribedByChip({
  label,
  marks,
  className,
  details,
}: {
  label: string;
  marks: ReactNode;
  className?: string;
  details: Detail[];
}) {
  return (
    <li className="st-described-by">
      <button type="button" className={className}>
        {marks}
        {label}
      </button>
      <dl className="st-described-by__tooltip">
        {kinds.map(({ kind, message }) => {
          const ofKind = details.filter((detail) => detail.kind === kind);
          if (ofKind.length === 0) return null;
          return (
            <div key={kind}>
              <dt>
                <Localized id={message} vars={{ count: ofKind.length }} />
              </dt>
              <dd>
                {ofKind.map(({ key, chip }) => (
                  <Fragment key={key}>{chip}</Fragment>
                ))}
              </dd>
            </div>
          );
        })}
      </dl>
    </li>
  );
}
