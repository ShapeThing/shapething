import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Shows the <dialog> as a modal while `open`, and closes it when no longer. A <dialog> is only
 * modal when opened with showModal(), which has no declarative form. `onOpen` runs right before
 * each opening, to start it afresh.
 */
export function useModal(open: boolean, onOpen?: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const opening = useEffectEvent(() => onOpen?.());
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) {
      opening();
      dialog?.showModal();
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return ref;
}
