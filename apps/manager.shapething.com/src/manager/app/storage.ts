import { use, useEffect, useState, type SetStateAction } from "react";
import { DataModelContext } from "../data-model/dataModelContext.ts";

// What the manager remembers per browser is remembered per data model: the key is `name` followed
// by the data model's IRI. The name alone on a page of the host's without one, such as DatasetQuery.
export function useStorageKey(name: string): string {
  const dataModel = use(DataModelContext);
  return dataModel ? `${name} ${dataModel.dataModelIRI.value}` : name;
}

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | undefined) {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not remembered then, it still works for this visit.
  }
}

// State kept in localStorage under `name` for the current data model, read again when that changes.
// `parse` gets null when nothing is stored, or what it can't read, and gives the default then.
export function useStored<T>(
  name: string,
  parse: (stored: string | null) => T,
  serialize: (value: T) => string,
): [T, (update: SetStateAction<T>) => void] {
  const key = useStorageKey(name);
  const [state, setState] = useState(() => ({ key, value: parse(readStored(key)) }));
  let current = state;
  if (state.key !== key) {
    current = { key, value: parse(readStored(key)) };
    setState(current);
  }
  useEffect(() => writeStored(current.key, serialize(current.value)), [current, serialize]);
  const setValue = (update: SetStateAction<T>) =>
    setState((previous) => ({
      key: previous.key,
      value: typeof update === "function" ? (update as (value: T) => T)(previous.value) : update,
    }));
  return [current.value, setValue];
}
