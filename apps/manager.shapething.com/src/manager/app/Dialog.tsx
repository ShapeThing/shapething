import { Localized, useLocalization } from "@fluent/react";
import { closeDialog, isLeaving, usePresentDialog } from "@shapething/shacl-renderer";
import {
  createContext,
  use,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import "./overlay.css";
import "./dialog.css";

// What is in a dialog can close it, as its buttons do.
type DialogState = {
  // As Cancel and ✕ do: asks first when that loses something.
  cancel: () => void;
  // When it is done, without asking.
  close: () => void;
  // Whether what is filled in would be lost.
  setDirty: (dirty: boolean) => void;
  isDirty: () => boolean;
  // Asks whether what is filled in may be lost, when there is anything.
  mayDiscard: () => Promise<boolean>;
  // The word on its Cancel button: a form of the renderer has the renderer's own strings.
  cancelLabel: string;
};

const DialogContext = createContext<DialogState | undefined>(undefined);

// Undefined outside a dialog, for a form that is also on a page.
export const useDialog = () => use(DialogContext);

type DialogProps = {
  title: ReactNode;
  // As wide as a question, a form, or as the window has room for.
  size?: "small" | "medium" | "large";
  className?: string;
  // Once it is closed, however that was.
  onClose: () => void;
  // Ends with DialogActions, or with a form that does.
  children: ReactNode;
};

// Every dialog: a title with ✕ beside it, what it is about, and its buttons at the bottom, the one that
// does it last. Open for as long as it is rendered.
export function Dialog({ title, size = "medium", className, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { l10n } = useLocalization();
  const dirty = useRef(false);
  const [asking, setAsking] = useState<{ answer: (yes: boolean) => void }>();

  // Also closed by the cleanup: a page left with its dialog open is hidden in an <Activity>
  // (KeepAliveOutlet), and an open modal dialog would keep the rest of the page inert. That is no
  // closing by the user.
  const closingItself = useRef(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    // Rather than its first button, ✕.
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      dirty.current = false;
      if (!element.open) return;
      closingItself.current = true;
      element.close();
    };
  }, []);

  usePresentDialog(dialog);

  const mayDiscard = async () => {
    if (!dirty.current) return true;
    const yes = await new Promise<boolean>((answer) => setAsking({ answer }));
    setAsking(undefined);
    if (yes) dirty.current = false;
    return yes;
  };
  const close = () => {
    dirty.current = false;
    void closeDialog(dialog.current);
  };
  const cancel = async () => {
    if (dialog.current && isLeaving(dialog.current)) return;
    await writeTypedValue();
    if (await mayDiscard()) close();
  };

  return (
    <dialog
      ref={dialog}
      className={["st-modal st-dialog", `st-dialog--${size}`, className].filter(Boolean).join(" ")}
      aria-labelledby={id}
      // A click beside it cancels it, as Escape does.
      closedby="any"
      // The dialogs in it, the renderer's own too, have their events bubble up to here.
      onCancel={(event) => {
        if (event.target !== dialog.current) return;
        event.preventDefault();
        void cancel();
      }}
      onClose={(event) => {
        if (event.target !== dialog.current) return;
        if (isLeaving(dialog.current)) return;
        if (closingItself.current) {
          closingItself.current = false;
        } else if (dirty.current) {
          // A browser closes a dialog without a cancel event at a second Escape in a row.
          dialog.current.showModal();
          void cancel();
        } else onClose();
      }}
    >
      <DialogContext
        value={{
          cancel: () => void cancel(),
          close,
          setDirty: (next) => {
            dirty.current = next;
          },
          isDirty: () => dirty.current,
          mayDiscard,
          cancelLabel: l10n.getString("cancel"),
        }}
      >
        <div className="st-modal__content">
          <header className="st-modal__header">
            <h2 id={id} className="st-modal__title">
              {title}
            </h2>
            <Localized id="close" attrs={{ "aria-label": true }}>
              <button type="button" className="st-icon-button" onClick={cancel}>
                <CloseIcon />
              </button>
            </Localized>
          </header>
          {children}
        </div>
      </DialogContext>
      {asking && (
        <QuestionDialog
          question={{
            title: l10n.getString("dialog-discard-title"),
            text: l10n.getString("dialog-discard-text"),
            action: l10n.getString("dialog-discard"),
            cancel: l10n.getString("dialog-keep-editing"),
            isDestructive: true,
          }}
          onAnswer={asking.answer}
        />
      )}
    </dialog>
  );
}

export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M18 6l-12 12" />
    <path d="M6 6l12 12" />
  </svg>
);

// A typed value is only written to a form's data when its field loses focus, and the form says it has
// changed right after that.
async function writeTypedValue() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  await new Promise((resolve) => setTimeout(resolve));
}

// The buttons at the bottom: Cancel, then what the dialog is for. A dialog that only shows something has
// Close in place of Cancel (`cancel`).
export function DialogActions({ cancel, children }: { cancel?: ReactNode; children?: ReactNode }) {
  return (
    <footer className="st-dialog__actions">
      <CancelButton>{cancel}</CancelButton>
      {children}
    </footer>
  );
}

function CancelButton({ children }: { children?: ReactNode }) {
  const dialog = useDialog();
  return (
    <button type="button" className="st-button" onClick={dialog?.cancel}>
      {children ?? dialog?.cancelLabel}
    </button>
  );
}

// The same buttons in a form of the renderer (its formActions). `submit` is a text, as Localized has the
// renderer's strings there. The form's own submit button is hidden (dialog.css): that says Update.
export function DialogFormActions({ submit }: { submit: string }) {
  return (
    <>
      <CancelButton />
      <button type="submit" className="st-button st-button--primary st-dialog__submit">
        {submit}
      </button>
    </>
  );
}

// What is asked before something that can't be undone. Texts, as the one who asks can have other strings
// than where it shows.
export type Question = {
  title: string;
  text?: string;
  // What yes does, on its button.
  action: string;
  cancel?: string;
  isDestructive?: boolean;
};

function QuestionDialog({
  question,
  onAnswer,
}: {
  question: Question;
  onAnswer: (yes: boolean) => void;
}) {
  // Answered once it is closed.
  const answer = useRef(false);
  return (
    <Dialog title={question.title} size="small" onClose={() => onAnswer(answer.current)}>
      {question.text && <p>{question.text}</p>}
      <QuestionActions
        question={question}
        onYes={() => {
          answer.current = true;
        }}
      />
    </Dialog>
  );
}

function QuestionActions({ question, onYes }: { question: Question; onYes: () => void }) {
  const dialog = useDialog();
  return (
    <footer className="st-dialog__actions">
      <button type="button" className="st-button" data-autofocus onClick={dialog?.close}>
        {question.cancel ?? <Localized id="cancel" />}
      </button>
      <button
        type="button"
        className={`st-button ${question.isDestructive ? "st-button--delete" : "st-button--primary"}`}
        onClick={() => {
          onYes();
          dialog?.close();
        }}
      >
        {question.action}
      </button>
    </footer>
  );
}

// The question that is open, asked from anywhere (ask), and shown once (Questions).
let current: { question: Question; onAnswer: (yes: boolean) => void } | undefined;
const listeners = new Set<() => void>();

function setCurrent(next: typeof current) {
  current = next;
  for (const listener of listeners) listener();
}

// Asks before going on, in place of the browser's confirm(). Another question takes the place of one that
// is still open, which is then a no.
export function ask(question: Question): Promise<boolean> {
  current?.onAnswer(false);
  return new Promise((resolve) => {
    setCurrent({
      question,
      onAnswer: (yes) => {
        setCurrent(undefined);
        resolve(yes);
      },
    });
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Where the questions of ask() show: once, at the root of the app.
export function Questions() {
  const asked = useSyncExternalStore(subscribe, () => current);
  return asked && <QuestionDialog key={asked.question.title} {...asked} />;
}
