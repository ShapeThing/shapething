import { Localized } from "@fluent/react";
import "./style.css";
import { useRef } from "react";
import { useFormShowsErrors } from "@/outputs/render/components/ErrorNavigator/index.tsx";

// The submitter EditModeWrapper's handleSubmit recognises to skip its sh:Violation check.
export const SAVE_WITH_VIOLATIONS = "st-save-with-violations";

/**
 * A second submit button, shown in place of the primary one only while the form shows a violation
 * (see Environment.enableSaveWithViolations, and style.css for hiding the primary one): submits
 * the form despite them. Rendered after the primary submit button, so pressing Enter in a field
 * keeps submitting through that one - the browser's implicit submission uses a form's first
 * submit button, hidden or not - which still refuses data with violations.
 */
export default function SaveWithViolationsButton() {
  const ref = useRef<HTMLButtonElement>(null);
  const hasErrors = useFormShowsErrors(ref);

  return (
    <Localized id="save-with-violations">
      <button
        ref={ref}
        type="submit"
        // Fields also carry their constraints as native pattern/min/max attributes, which would
        // otherwise make the browser refuse the submit before handleSubmit sees it.
        formNoValidate
        name={SAVE_WITH_VIOLATIONS}
        className="st-button st-button--primary st-button--severity st-save-with-violations"
        hidden={!hasErrors}
      >
        Save with validation failures
      </button>
    </Localized>
  );
}
