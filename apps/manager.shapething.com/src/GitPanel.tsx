import { ModalPresence } from "@shapething/shacl-renderer";
import { Localized, useLocalization } from "@fluent/react";
import { useEffect, useState, type ReactNode } from "react";
import { CORS_PROXY_URL } from "./corsProxy.ts";
import { Dialog, DialogActions, useDialog } from "./manager/index.tsx";
import {
  httpsRemote,
  type FileChange,
  type Repository,
  type RepositoryInfo,
} from "./git/repository.ts";

// Publishing, in words without git's: the changed files are saved as a version (a commit) and, when
// the folder has an online copy (a remote), sent there (a push). A version that could not be sent
// is sent with the next publish.

type Status = { info: RepositoryInfo; changes: FileChange[]; unpublished: number };

// Remembered for the browser tab only: closing it forgets the token.
const TOKEN_KEY = "manager:git-token";
const AUTHOR_KEY = "manager:git-author";

const readSession = (key: string) => {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

const readAuthor = (): { name?: string; email?: string } => {
  try {
    return JSON.parse(localStorage.getItem(AUTHOR_KEY) ?? "{}");
  } catch {
    return {};
  }
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Message ids.
const changeLabels: Record<FileChange["change"], string> = {
  added: "git-change-added",
  modified: "git-change-modified",
  deleted: "git-change-deleted",
};

// A description that is fine to keep as is, so publishing can be one click: its message's arguments.
const defaultDescription = (changes: FileChange[]) => {
  const names = changes.map(({ filepath }) => filepath.split("/").pop());
  return { files: names.slice(0, 3).join(", "), more: Math.max(0, names.length - 3) };
};

// Where the online copy is, as people know it: github.com/org/repo.
const onlineLocation = (remoteUrl: string) =>
  httpsRemote(remoteUrl)
    .replace(/^https?:\/\//, "")
    .replace(/\.git$/, "");

export function GitPanel({ repository, refresh }: { repository: Repository; refresh: number }) {
  const [status, setStatus] = useState<Status>();
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string>();
  const [loadError, setLoadError] = useState<string>();
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(false);
  // For the strings that aren't rendered: a thrown error's message, a textarea's default value.
  const { l10n } = useLocalization();

  useEffect(() => {
    let current = true;
    Promise.all([repository.info(), repository.changes(), repository.unpushedCount()])
      .then(([info, changes, unpublished]) => current && setStatus({ info, changes, unpublished }))
      .catch((error: unknown) => current && setLoadError(message(error)));
    return () => {
      current = false;
    };
  }, [repository, refresh, reload]);

  if (!status) {
    return loadError ? (
      <span className="git-panel__error" role="alert" title={loadError}>
        <Localized id="git-unavailable" vars={{ error: loadError }} />
      </span>
    ) : null;
  }

  const { info, changes, unpublished } = status;
  const author = { ...info.author, ...readAuthor() };
  const token = readSession(TOKEN_KEY);
  const online = info.remoteUrl ? onlineLocation(info.remoteUrl) : undefined;
  const hasChanges = changes.length > 0;
  const waiting = online ? unpublished : 0;
  const pending = changes.length + waiting;
  // Without an online copy, publishing keeps the version in the folder only.
  const action = online ? "git-publish" : "git-save-version";

  const publish = async (data: FormData) => {
    setError(undefined);
    setPublishing(true);
    try {
      if (hasChanges) {
        const name = data.get("name") as string;
        const email = data.get("email") as string;
        try {
          localStorage.setItem(AUTHOR_KEY, JSON.stringify({ name, email }));
        } catch {}
        await repository.commit(data.get("description") as string, { name, email });
      }
      if (online) {
        const publishToken = data.get("token") as string;
        try {
          await repository.push({ token: publishToken, username: data.get("username") as string });
        } catch (error) {
          throw new Error(
            hasChanges
              ? l10n.getString("git-kept-unpublished", { error: message(error) })
              : message(error),
          );
        }
        try {
          sessionStorage.setItem(TOKEN_KEY, publishToken);
        } catch {}
      }
      setOpen(false);
    } catch (error) {
      setError(message(error));
    } finally {
      setPublishing(false);
      setReload((reload) => reload + 1);
    }
  };

  return (
    <div className="git-panel">
      {/* Only a .title, which says why there is nothing to do: the button keeps its children. */}
      <Localized id="git-everything-published" attrs={{ title: pending === 0 }}>
        <button
          type="button"
          className="st-button"
          disabled={pending === 0}
          onClick={() => {
            setError(undefined);
            setOpen(true);
          }}
        >
          <Localized id={action} />
          {pending > 0 && <span className="git-panel__count">{pending}</span>}
        </button>
      </Localized>

      <ModalPresence>
        {open && (
          <Dialog
            title={
              hasChanges ? (
                <Localized id={`${action}-files`} vars={{ count: changes.length }} />
              ) : (
                <Localized id={action} />
              )
            }
            className="git-dialog"
            onClose={() => setOpen(false)}
          >
            {/* Keyed by what there is to publish, so the defaults follow it. */}
            <PublishForm key={`${changes.length} ${waiting}`} onPublish={publish}>
              {hasChanges ? (
                <>
                  <ul className="git-dialog__files">
                    {changes.map(({ filepath, change }) => (
                      <li key={filepath} data-change={change}>
                        <span>
                          <Localized id={changeLabels[change]} />
                        </span>{" "}
                        {filepath}
                      </li>
                    ))}
                  </ul>
                  <label>
                    <Localized id="git-description" />
                    <textarea
                      name="description"
                      className="st-input"
                      required
                      rows={2}
                      defaultValue={l10n.getString(
                        "git-default-description",
                        defaultDescription(changes),
                      )}
                    />
                  </label>
                  <details className="git-dialog__more" open={!author.name || !author.email}>
                    <summary>
                      <Localized id="git-by" />{" "}
                      {author.name && (
                        <span className="app-hint">
                          {author.name} &lt;{author.email}&gt;
                        </span>
                      )}
                    </summary>
                    <div className="git-dialog__row">
                      <label>
                        <Localized id="git-name" />
                        <input
                          name="name"
                          className="st-input"
                          required
                          defaultValue={author.name}
                        />
                      </label>
                      <label>
                        <Localized id="git-email" />
                        <input
                          name="email"
                          type="email"
                          className="st-input"
                          required
                          defaultValue={author.email}
                        />
                      </label>
                    </div>
                  </details>
                </>
              ) : (
                <p>
                  <Localized id="git-waiting" vars={{ count: waiting }} />
                </p>
              )}

              {online && (
                <details className="git-dialog__more" open={!token}>
                  <summary>
                    <Localized id="git-to" /> <span className="app-hint">{online}</span>
                  </summary>
                  <Localized
                    id="git-token-hint"
                    vars={{ online, proxy: new URL(CORS_PROXY_URL).host }}
                    elems={{ code: <code /> }}
                  >
                    <p className="app-hint" />
                  </Localized>
                  <label>
                    <Localized id="git-token" />
                    <input
                      name="token"
                      type="password"
                      className="st-input"
                      required
                      autoComplete="off"
                      defaultValue={token}
                    />
                  </label>
                  <label>
                    <Localized id="git-username" elems={{ hint: <span className="app-hint" /> }}>
                      <span />
                    </Localized>
                    <input name="username" className="st-input" autoComplete="username" />
                  </label>
                </details>
              )}

              {error && (
                <p className="app-error" role="alert">
                  {error}
                </p>
              )}

              <DialogActions>
                <button
                  type="submit"
                  className="st-button st-button--primary"
                  disabled={publishing}
                >
                  <Localized id={publishing ? "git-publishing" : action} />
                </button>
              </DialogActions>
            </PublishForm>
          </Dialog>
        )}
      </ModalPresence>
    </div>
  );
}

function PublishForm({
  onPublish,
  children,
}: {
  onPublish: (data: FormData) => void;
  children: ReactNode;
}) {
  const dialog = useDialog();
  return (
    <form
      // What is typed; the texts it starts with come back by themselves.
      onChange={() => dialog?.setDirty(true)}
      onSubmit={(event) => {
        event.preventDefault();
        onPublish(new FormData(event.currentTarget));
      }}
    >
      {children}
    </form>
  );
}
