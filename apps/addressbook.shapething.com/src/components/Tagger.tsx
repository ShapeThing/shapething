import { peopleCount } from "./common.tsx";
import { useState } from "react";
import { type ContactListItem, type TagCount, tagKey } from "../contacts.ts";

export type Picking = {
  picked: Map<string, ContactListItem>;
  onPick: (picked: Map<string, ContactListItem>) => void;
  // Tags the picked people, and says how that went.
  onTag: (tag: string) => Promise<string>;
  onDone: () => void;
};
// Below the list while picking: who is picked, and the tag to give them.
export function Tagger({
  picking: { picked, onPick, onTag, onDone },
  shown,
  tags,
}: {
  picking: Picking;
  shown: ContactListItem[];
  tags: TagCount[];
}) {
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean }>();

  const allShownPicked = shown.length > 0 && shown.every(({ graph }) => picked.has(graph.value));
  const pickShown = (pick: boolean) => {
    const next = new Map(picked);
    for (const person of shown) {
      if (pick) next.set(person.graph.value, person);
      else next.delete(person.graph.value);
    }
    onPick(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Written as the book has it already, when it has it in another case.
    const value = tags.find((count) => tagKey(count.tag) === tagKey(tag))?.tag ?? tag.trim();
    if (!value || picked.size === 0) return;
    setBusy(true);
    setMessage(undefined);
    try {
      setMessage({ text: await onTag(value) });
      setTag("");
      // Tagged: the next tag is for other people.
      onPick(new Map());
    } catch (error) {
      setMessage({ text: `The tag could not be added: ${String(error)}`, isError: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tagger" aria-label="Tag the picked people">
      <div className="tagger__picked">
        <strong>
          {picked.size === 0 ? "Pick people above" : `${peopleCount(picked.size)} picked`}
        </strong>
        {shown.length > 0 && (
          <button
            type="button"
            className="button button--quiet"
            onClick={() => pickShown(!allShownPicked)}
          >
            {allShownPicked ? "Unpick the ones shown" : `Pick all ${shown.length} shown`}
          </button>
        )}
        {picked.size > 0 && !allShownPicked && (
          <button type="button" className="button button--quiet" onClick={() => onPick(new Map())}>
            Unpick all
          </button>
        )}
      </div>
      <form className="tagger__form" onSubmit={submit}>
        <label className="tagger__field">
          <span className="visually-hidden">Tag</span>
          <input
            className="tagger__input"
            list="tagger-tags"
            placeholder="A tag, such as family"
            autoComplete="off"
            value={tag}
            onChange={(event) => setTag(event.currentTarget.value)}
          />
        </label>
        <datalist id="tagger-tags">
          {tags.map(({ tag }) => (
            <option key={tagKey(tag)} value={tag} />
          ))}
        </datalist>
        <button
          type="submit"
          className={busy ? "button button--primary button--busy" : "button button--primary"}
          disabled={busy || picked.size === 0 || !tag.trim()}
        >
          {busy ? "Adding…" : "Add tag"}
        </button>
        <button type="button" className="button button--quiet" onClick={onDone}>
          Done
        </button>
      </form>
      {message && (
        <p
          className={
            message.isError ? "notice notice--error tagger__message" : "notice tagger__message"
          }
          role="status"
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
