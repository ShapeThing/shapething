import type { Term } from "@rdfjs/types";
import { Fragment, useContext, type ReactElement, type ReactNode } from "react";
import { stringToGradient } from "@/helpers/stringToGradient.ts";
import Tooltip from "@/outputs/render/components/Tooltip/index.tsx";
import ValueChip from "@/outputs/render/components/ValueChip/index.tsx";
import { environmentContext } from "@/outputs/render/contexts/environmentContext.tsx";
import { visibleClassifications } from "@/outputs/render/components/ClassificationChip/visibleClassifications.ts";
import "./style.css";

export type Classification = { term: Term; label: string; color?: string };

type Props = {
  classification: Classification;
  size?: "small" | "medium" | "large";
  // See ValueChip.iriLink: false when the chip sits inside a host's own link (a tree row).
  iriLink?: boolean;
};

// The one shui:ClassificationRole chip every value display shares (AutoCompleteOption, Teaser,
// LabelViewer). st:ColorRole (classification.color, see resolution/label.ts's valueNodeColor) wins
// when the classification's own class declares one - the hash-derived gradient is only a fallback
// for the (far more common) case where no such role is declared. The gradient is keyed on the
// classification's IRI rather than its label, so the same value reads the same colour in every
// language and in every host (the Manager's hierarchy tree tints its own chips the same way).
export default function ClassificationChip({
  classification,
  size = "small",
  iriLink = true,
}: Props) {
  const colors = classification.color
    ? [classification.color]
    : stringToGradient(classification.term.value);

  return (
    <ValueChip
      colors={colors}
      label={classification.label}
      size={size}
      term={classification.term}
      iriLink={iriLink}
    />
  );
}

// How many ClassificationChips render before the rest collapse into a single "+N" chip.
const VISIBLE_CLASSIFICATIONS = 2;

type ChipsProps = {
  classifications?: Classification[];
  size?: "small" | "medium" | "large";
  iriLink?: boolean;
  // What a host puts around each chip, those in the "+N" tooltip too: a link of its own (with
  // iriLink false, so there is no link in a link).
  wrapChip?: (chip: ReactElement, classification: Classification) => ReactNode;
};

// Every one of a value's shui:ClassificationRole values (see query.ts's toResolvedTerms), sorted by
// label so the same ones always stay visible - past VISIBLE_CLASSIFICATIONS, the rest collapse into
// one "+N" chip whose Tooltip still lists them, so a value in many schemes keeps its row compact.
export function ClassificationChips({
  classifications = [],
  size = "small",
  iriLink = true,
  wrapChip = (chip) => chip,
}: ChipsProps) {
  // None in a host's own tree, outside any ShaclRenderer: that leaves out its own beforehand.
  const hiddenClassifications = useContext(environmentContext)?.hiddenClassifications;
  const sorted = visibleClassifications(classifications, hiddenClassifications).toSorted((a, b) =>
    a.label.localeCompare(b.label),
  );
  const visible = sorted.slice(0, VISIBLE_CLASSIFICATIONS);
  const hidden = sorted.slice(VISIBLE_CLASSIFICATIONS);
  const chip = (classification: Classification) => (
    <Fragment key={`${classification.term.termType}:${classification.term.value}`}>
      {wrapChip(
        <ClassificationChip classification={classification} size={size} iriLink={iriLink} />,
        classification,
      )}
    </Fragment>
  );

  return (
    <>
      {visible.map(chip)}
      {hidden.length > 0 && (
        <Tooltip
          bare
          enabled
          placement="top"
          className="st-classification-chips__more"
          tip={<span className="st-classification-chips__hidden">{hidden.map(chip)}</span>}
        >
          {/* Focusable, as the chips in its tooltip can't be reached by keyboard otherwise. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <span className={`st-value-chip st-value-chip--${size}`} tabIndex={0}>
            <span className="st-value-chip__label">+{hidden.length}</span>
          </span>
        </Tooltip>
      )}
    </>
  );
}
