import { Localized, useLocalization } from "@fluent/react";
import { use } from "react";
import { SaveContext } from "../data-model/dataModelContext.ts";
import { ask } from "./Dialog.tsx";
import { useRefreshing } from "../data-model/storeCache.ts";

export function SaveButton() {
  const { pending, saving, updating, save, discard } = use(SaveContext);
  const refreshing = useRefreshing();
  const { l10n } = useLocalization();

  return (
    <div className="st-manager__save-area">
      <span className="st-manager__status" aria-live="polite">
        {updating || refreshing ? (
          <Localized id="updating" />
        ) : (
          save && pending > 0 && <Localized id="changes-pending" vars={{ count: pending }} />
        )}
      </span>
      {save && discard && pending > 0 && (
        <button
          type="button"
          className="st-button st-manager__cancel"
          disabled={saving}
          onClick={async () => {
            const yes = await ask({
              title: l10n.getString("discard-title", { count: pending }),
              text: l10n.getString("discard-description"),
              action: l10n.getString("discard"),
              isDestructive: true,
            });
            if (yes) discard();
          }}
        >
          <Localized id="discard" />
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
        </button>
      )}
    </div>
  );
}
