import { Localized } from "@fluent/react";
import { Violation } from "@/helpers/icons.tsx";
import "./style.css";

/** On the button of a tab with a field that has an sh:Violation: its fields may not be rendered. */
export default function TabErrorMark() {
  return (
    <Localized id="tab-has-errors" attrs={{ "aria-label": true }}>
      <span
        className="st-tab-error-mark"
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- wraps an inline SVG component, which an <img> can't
        role="img"
        aria-label="Has errors"
      >
        <Violation />
      </span>
    </Localized>
  );
}
