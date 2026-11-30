import { useModal } from "./useModal.ts";
import { useState } from "react";
import { type AddressBook, resetShape, SHAPE_FILE } from "../../addressBook.ts";

type ResetShapeDialogProps = {
  book: AddressBook;
  open: boolean;
  onClose: () => void;
  onReset: () => void;
};
// Asks first: putting the app's own shape back loses whatever was changed in the folder's.
export function ResetShapeDialog({ book, open, onClose, onReset }: ResetShapeDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const dialogRef = useModal(open, () => setError(undefined));

  const reset = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await resetShape(book);
      onReset();
    } catch (cause) {
      setError(`The shape could not be reset: ${String(cause)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet sheet--small"
      aria-labelledby="reset-shape-title"
      onClose={(event) => event.target === dialogRef.current && open && onClose()}
    >
      <h2 id="reset-shape-title" className="sheet__title">
        Reset the contact shape?
      </h2>
      <p>
        <code>{SHAPE_FILE}</code> in this folder decides how every person is shown and edited. This
        replaces it with the one this app comes with, so changes made to it are lost. The people
        themselves stay as they are.
      </p>
      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}
      <div className="sheet__actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={busy ? "button button--danger button--busy" : "button button--danger"}
          onClick={() => void reset()}
          disabled={busy}
        >
          {busy ? "Resetting…" : "Reset the shape"}
        </button>
      </div>
    </dialog>
  );
}
