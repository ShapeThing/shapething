import { LocalStore } from "@shapething/localstore";
import { use, useState } from "react";
import { SHAPE_FILE } from "../addressBook.ts";

export const supported = typeof globalThis.showDirectoryPicker === "function";
type FolderPickerProps = {
  mountsPromise: Promise<string[]>;
  onOpen: (name?: string) => void;
  error?: string;
};
export function FolderPicker({ mountsPromise, onOpen, error }: FolderPickerProps) {
  const [mounts, setMounts] = useState(use(mountsPromise));
  const [removeError, setRemoveError] = useState<string>();

  // Only the connection is forgotten, the folder on disk stays as it is.
  const remove = async (name: string) => {
    setRemoveError(undefined);
    try {
      await LocalStore.removeMount(name);
      setMounts((mounts) => mounts.filter((mount) => mount !== name));
    } catch (error) {
      setRemoveError(String(error));
    }
  };

  return (
    <main className="cover">
      <h1 className="cover__title">Address book</h1>
      <p className="cover__lede">
        Your contacts, kept in a folder on this computer: one file per person, nothing sent
        anywhere. What a person holds is written in the folder's <code>{SHAPE_FILE}</code>, so you
        can change it.
      </p>
      {!supported ? (
        <p className="notice notice--error">
          This browser can't open folders on your computer. Open this page in Chrome or Edge.
        </p>
      ) : (
        <>
          <button type="button" className="button button--primary" onClick={() => onOpen()}>
            Open a folder
          </button>
          {mounts.length > 0 && (
            <section className="cover__recent" aria-labelledby="recent-title">
              <h2 id="recent-title" className="cover__subtitle">
                Opened before
              </h2>
              <ul className="ruled">
                {mounts.map((name) => (
                  <li key={name} className="ruled__row cover__folder">
                    <button type="button" className="cover__open" onClick={() => onOpen(name)}>
                      {name}
                    </button>
                    <button
                      type="button"
                      className="button button--quiet"
                      aria-label={`Forget ${name}`}
                      title="Removes it from this list. The folder itself is kept."
                      onClick={() => remove(name)}
                    >
                      Forget
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {error && <p className="notice notice--error">{error}</p>}
      {removeError && <p className="notice notice--error">{removeError}</p>}
    </main>
  );
}
