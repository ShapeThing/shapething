import { useModal } from "./useModal.ts";
import { useId, useState } from "react";
import {
  addDummyPeople,
  type AddressBook,
  type ContactShapes,
  SHAPE_FILE,
} from "../../addressBook.ts";

type GenerateDialogProps = {
  book: AddressBook;
  shapesPromise: Promise<ContactShapes>;
  open: boolean;
  onClose: () => void;
  onGenerated: () => void;
};
// Adds made-up people, faked from the folder's contact shape, to try the address book out with.
export function GenerateDialog({
  book,
  shapesPromise,
  open,
  onClose,
  onGenerated,
}: GenerateDialogProps) {
  const countId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const dialogRef = useModal(open, () => setError(undefined));

  const generate = async (count: number) => {
    setBusy(true);
    setError(undefined);
    try {
      await addDummyPeople(book, await shapesPromise, count);
      onGenerated();
    } catch (cause) {
      setError(`The people could not be generated: ${String(cause)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="sheet sheet--small"
      aria-labelledby="generate-title"
      onClose={(event) => event.target === dialogRef.current && open && onClose()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const count = Number(new FormData(event.currentTarget).get("count"));
          void generate(count);
        }}
      >
        <h2 id="generate-title" className="sheet__title">
          Generate dummy data
        </h2>
        <p>
          Adds made-up people to this folder, each in a file of their own, filled in from{" "}
          <code>{SHAPE_FILE}</code>.
        </p>
        <label className="generate__field" htmlFor={countId}>
          How many people
        </label>
        <input
          id={countId}
          name="count"
          type="number"
          className="tagger__input"
          min={1}
          max={1000}
          defaultValue={10}
          required
          disabled={busy}
        />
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
            type="submit"
            className={busy ? "button button--primary button--busy" : "button button--primary"}
            disabled={busy}
          >
            {busy ? "Generating…" : "Generate"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
