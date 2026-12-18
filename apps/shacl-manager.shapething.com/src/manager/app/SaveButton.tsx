import { Localized, useLocalization } from "@fluent/react";
import { use } from "react";
import { SaveContext } from "../data-model/dataModelContext.ts";
import { useRefreshing } from "../data-model/storeCache.ts";

export function SaveButton() {
  const { pending, saving, updating, save, discard } = use(SaveContext);
  const refreshing = useRefreshing();
  // confirm() takes a string.
  const { l10n } = useLocalization();

  return (
    <div className="st-manager__save-area">
      <span className="st-manager__status" aria-live="polite">
        {(updating || refreshing) && <Localized id="updating" />}
      </span>
      {save && discard && pending > 0 && (
        <button
          type="button"
          className="st-button st-manager__cancel"
          disabled={saving}
          onClick={() => {
            if (confirm(l10n.getString("discard-confirm", { count: pending }))) discard();
          }}
        >
          <Localized id="cancel" />
        </button>
      )}
      {save && (
        <button
          type="button"
          className="st-button st-manager__save"
          disabled={pending === 0 || saving}
          onClick={save}
        >
          <Localized id={saving ? "saving" : "save-changes"} />
          {pending > 0 && <span className="st-manager__tab-count">{pending}</span>}
        </button>
      )}
    </div>
  );
}
