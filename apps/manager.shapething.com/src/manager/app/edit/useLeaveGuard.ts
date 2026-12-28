import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";

// The ways out of a form that are not its own buttons: Back, and leaving or reloading the page. Here
// and not in the dialog, as a router has one blocker at a time and a page has many closed dialogs.
export function useLeaveGuard({
  isDirty,
  mayDiscard,
}: {
  isDirty: () => boolean;
  mayDiscard: () => Promise<boolean>;
}) {
  const blocker = useBlocker(isDirty);
  // Asked once for each time it is blocked, though the effect runs on.
  const asking = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    void mayDiscard().then((yes) => {
      asking.current = false;
      if (yes) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, mayDiscard]);
  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [isDirty]);
}
