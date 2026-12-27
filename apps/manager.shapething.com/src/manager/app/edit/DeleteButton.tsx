import { Localized, useLocalization } from "@fluent/react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useCommit, useDataModel } from "../../data-model/dataModelContext.ts";
import { deleteNode, isOwn } from "../../data-model/editGraphs.ts";
import type { Resource } from "../../data-model/rdf.ts";
import { ask } from "../Dialog.tsx";
import { useLeave } from "../Found.tsx";
import { useTermLabel } from "../termLabel.ts";

// Deletes a node of the data model's own graph, after asking. Its page is gone then: this goes up
// to the route above it, e.g. the list it was in - once the edited data model is in place. The
// commit lands in a transition, so going up straight away would show the list as it was, and a list
// that opens its first item (SelectFirst) could open the deleted one again.
// `label`: its name, for a node the manager's own labels don't know (see ResourceLabel).
export function DeleteButton({ term, label }: { term: Resource; label?: string }) {
  const dataModel = useDataModel();
  const commit = useCommit();
  const navigate = useNavigate();
  const leave = useLeave();
  const termLabel = useTermLabel();
  const { l10n } = useLocalization();
  const [deleting, setDeleting] = useState(false);
  const own = isOwn(dataModel, term);

  useEffect(() => {
    if (deleting && !own) navigate("..", { replace: true });
  }, [deleting, own, navigate]);

  if (!own) return null;

  const remove = async () => {
    const yes = await ask({
      title: l10n.getString("delete-title", { label: label ?? termLabel(term) }),
      text: l10n.getString("delete-description"),
      action: l10n.getString("delete"),
      isDestructive: true,
    });
    if (!yes) return;
    setDeleting(true);
    leave();
    commit(deleteNode(dataModel, term));
  };

  return (
    <button type="button" className="st-button st-button--delete" onClick={remove}>
      <Localized id="delete" />
    </button>
  );
}
