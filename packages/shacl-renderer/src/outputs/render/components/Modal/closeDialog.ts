/**
 * Lets a dialog move or fade out of view, for as long as its own CSS has it do so under
 * `[data-closing]` (see style.css). It stays open meanwhile, because a closed dialog is gone at once in
 * some browsers, but nothing in it can be used anymore: a second click would submit it twice.
 */
export async function leaveDialog(dialog: HTMLDialogElement): Promise<void> {
  dialog.dataset.closing = "";
  dialog.inert = true;
  await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
}

/** While it is, its own "close" and "cancel" are to be ignored: closeDialog has it close once. */
export const isLeaving = (dialog: HTMLDialogElement) => dialog.dataset.closing !== undefined;

/** Undoes leaveDialog: for a dialog that is opened again. */
export function stayDialog(dialog: HTMLDialogElement) {
  delete dialog.dataset.closing;
  dialog.inert = false;
}

/** Closes a dialog once it is out of view, unless it was opened again before that. */
export async function closeDialog(dialog: HTMLDialogElement | null): Promise<void> {
  if (!dialog?.open || isLeaving(dialog)) return;
  await leaveDialog(dialog);
  if (!isLeaving(dialog)) return;
  // First, as close() gives the focus back.
  stayDialog(dialog);
  if (dialog.open) dialog.close();
  // Closed by the browser meanwhile, at a second Escape: that "close" was not heard (see isLeaving).
  else if (dialog.isConnected) dialog.dispatchEvent(new Event("close"));
}
