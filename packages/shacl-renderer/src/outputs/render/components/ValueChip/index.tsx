import { Localized } from "@fluent/react";
import type { Term } from "@rdfjs/types";
import { Close, Link as LinkIcon } from "@/helpers/icons.tsx";
import Link from "@/outputs/render/components/Link/index.tsx";
import "./style.css";

type Props = {
  term: Term;
  label: string;
  onRemove?: () => void;
  colors?: string[];
  size?: "small" | "medium" | "large";
  // Whether a NamedNode term's IRI renders as a link (the little link icon). False when the chip
  // sits inside a host's own link (a tree row's <a>), where a nested link would be invalid: the
  // icon still shows, just as a non-interactive mark.
  iriLink?: boolean;
};

// A compact, fixed-height stand-in for AutoCompleteOption where several values render side by
// side in one widget (see SubClassEditor's multi-value pills) - AutoCompleteOption's optional
// depiction/classification make its height vary per value, which looks inconsistent repeated inline;
// this instead always renders at the same height as every other widget's single-value row.
export default function ValueChip({
  term,
  label,
  colors,
  onRemove,
  size = "medium",
  iriLink = true,
}: Props) {
  const icon = <LinkIcon />;
  return (
    <span
      className={`st-value-chip ${size ? `st-value-chip--${size}` : ""} ${colors ? `st-value-chip--colored--${colors.length}` : ""}`}
      style={Object.fromEntries(colors?.map((color, index) => [`--color-${index}`, color]) ?? [])}
    >
      <span className="st-value-chip__label">{label}</span>
      {term.termType === "NamedNode" &&
        (iriLink ? (
          <Link
            className="st-value-chip__iri"
            href={term.value}
            target="_blank"
            rel="noopener noreferrer"
          >
            {icon}
          </Link>
        ) : (
          <span className="st-value-chip__iri" aria-hidden="true">
            {icon}
          </span>
        ))}
      {onRemove && (
        <Localized id="property-remove-value" attrs={{ "aria-label": true }}>
          <button
            type="button"
            className="st-value-chip__remove"
            aria-label="Remove value"
            onClick={onRemove}
          >
            <Close />
          </button>
        </Localized>
      )}
    </span>
  );
}
