import {
  createContext,
  Fragment,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { leaveDialog } from "./closeDialog.ts";

const presenceContext = createContext<Set<HTMLDialogElement> | undefined>(undefined);

/** Has the ModalPresence around a dialog, if any, wait for it to be out of view. */
export function usePresentDialog(dialogRef: RefObject<HTMLDialogElement | null>) {
  const dialogs = useContext(presenceContext);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dialogs) return;
    dialogs.add(dialog);
    return () => {
      dialogs.delete(dialog);
    };
  }, [dialogRef, dialogs]);
}

/**
 * Around a modal that is only rendered while it is open (`{draft && <DraftModal … />}`): keeps it
 * rendered, as it last was, until it is out of view (see leaveDialog).
 */
export default function ModalPresence({ children }: { children: ReactNode }) {
  const isPresent = Boolean(children);
  const [shown, setShown] = useState<ReactNode>(children);
  const [wasPresent, setWasPresent] = useState(isPresent);
  // Another opening is another modal, also when the one before is still on its way out.
  const [opening, setOpening] = useState(0);
  if (isPresent && shown !== children) setShown(children);
  if (isPresent !== wasPresent) {
    setWasPresent(isPresent);
    if (isPresent) setOpening(opening + 1);
  }

  const dialogs = useMemo(() => new Set<HTMLDialogElement>(), []);
  const current = useRef(0);
  useLayoutEffect(() => {
    const run = ++current.current;
    if (isPresent) return;
    void Promise.all([...dialogs].filter((dialog) => dialog.open).map(leaveDialog)).then(() => {
      if (current.current === run) setShown(null);
    });
  }, [isPresent, dialogs]);

  const content = isPresent ? children : shown;
  if (!content) return null;
  return (
    <presenceContext.Provider value={dialogs}>
      <Fragment key={opening}>{content}</Fragment>
    </presenceContext.Provider>
  );
}
