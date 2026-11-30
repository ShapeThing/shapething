import { SHAPE_FILE } from "../addressBook.ts";
import { useEffect, useId, useRef, useState } from "react";

// Edit and Delete, at the top of the open person.
type BookMenuProps = {
  // Picking people to tag: the menu item turns it off again.
  picking: boolean;
  onAddPerson: () => void;
  onTagPeople: () => void;
  importing: boolean;
  onImport: (files: File[]) => void;
  onFindDuplicates: () => void;
  onResetShape: () => void;
  // Hidden: shown while Ctrl is held.
  onGenerate: () => void;
  // Named after the folder that is open.
  folderName: string;
  onClose: () => void;
};
/**
 * What is done to the book as a whole, in one menu: a popover, so it opens, closes on a click
 * elsewhere or Escape and is placed below its button by the browser itself.
 */
export function BookMenu({
  picking,
  onAddPerson,
  onTagPeople,
  importing,
  onImport,
  onFindDuplicates,
  onResetShape,
  onGenerate,
  folderName,
  onClose,
}: BookMenuProps) {
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const ctrlHeld = useCtrlHeld();
  return (
    <>
      <button type="button" className="button book__menu-button" popoverTarget={menuId}>
        {importing ? "Importing…" : "Menu"}
      </button>
      <div ref={menuRef} id={menuId} popover="auto" className="menu" role="menu">
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={onAddPerson}
        >
          Add person
        </button>
        <button
          type="button"
          className="menu__item"
          role="menuitemcheckbox"
          aria-checked={picking}
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="Pick people from the list and give them all the same tag"
          onClick={onTagPeople}
        >
          {picking ? "Stop tagging" : "Tag people"}
        </button>
        <hr className="menu__divider" />
        <label
          className="menu__item"
          role="menuitem"
          title="A vCard file (.vcf), as your phone's Contacts app exports it. You can also drop it on the page."
        >
          <input
            type="file"
            className="visually-hidden"
            accept=".vcf,.vcard,text/vcard,text/x-vcard"
            multiple
            disabled={importing}
            onChange={(event) => {
              const files = [...(event.currentTarget.files ?? [])];
              // Cleared, so choosing the same file again is a change too.
              event.currentTarget.value = "";
              menuRef.current?.hidePopover();
              onImport(files);
            }}
          />
          Import contacts…
        </label>
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="People who are in the book twice, by name, email address or phone number"
          onClick={onFindDuplicates}
        >
          Find duplicates
        </button>
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title={`Replace ${SHAPE_FILE} in the folder with the one this app comes with`}
          onClick={onResetShape}
        >
          Reset contact shape…
        </button>
        <hr className="menu__divider" hidden={!ctrlHeld} />
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          hidden={!ctrlHeld}
          popoverTarget={menuId}
          popoverTargetAction="hide"
          title="Add made-up people, faked from the contact shape"
          onClick={onGenerate}
        >
          Generate dummy data…
        </button>
        <hr className="menu__divider" />
        <button
          type="button"
          className="menu__item"
          role="menuitem"
          popoverTarget={menuId}
          popoverTargetAction="hide"
          onClick={onClose}
        >
          Close folder&nbsp;<i>{folderName}</i>
        </button>
      </div>
    </>
  );
}
// Whether the Ctrl key is held down. CSS can't see the keyboard, so this is the one place it's read.
function useCtrlHeld() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const update = (event: KeyboardEvent) => setHeld(event.ctrlKey);
    // Let go of outside the page, the key up is never seen.
    const release = () => setHeld(false);
    window.addEventListener("keydown", update);
    window.addEventListener("keyup", update);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", update);
      window.removeEventListener("keyup", update);
      window.removeEventListener("blur", release);
    };
  }, []);
  return held;
}
