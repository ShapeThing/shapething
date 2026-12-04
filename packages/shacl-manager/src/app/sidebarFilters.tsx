import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import type { Origin, Perspective } from "./paths.ts";

// What the sidebar shows, each toggled on its own: knowledge (OWL classes) and shapes (SHACL shapes
// and groups), from the data model itself (managed) and from its imports.
export type Toggles = { owl: boolean; shacl: boolean; managed: boolean; imported: boolean };
export type Toggle = keyof Toggles;

const defaultToggles: Toggles = { owl: true, shacl: true, managed: true, imported: false };
const storageKey = "st-sidebar-filters";

// The toggles as last set, per browser; anything missing or unreadable takes its default.
function loadToggles(): Toggles {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const next = { ...defaultToggles };
    for (const key of Object.keys(next) as Toggle[]) {
      const value = (stored as Partial<Record<Toggle, unknown>>)?.[key];
      if (typeof value === "boolean") next[key] = value;
    }
    return next;
  } catch {
    return defaultToggles;
  }
}

function saveToggles(toggles: Toggles) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(toggles));
  } catch {
    // Not remembered then, it still works for this visit.
  }
}

type Filters = { toggles: Toggles; setToggles: (update: (current: Toggles) => Toggles) => void };

const FiltersContext = createContext<Filters | undefined>(undefined);

// The sidebar's toggles, held above it so a page can set them (FilterLink).
export function SidebarFiltersProvider({ children }: { children: ReactNode }) {
  const [toggles, setToggles] = useState(loadToggles);
  useEffect(() => saveToggles(toggles), [toggles]);
  return <FiltersContext value={{ toggles, setToggles }}>{children}</FiltersContext>;
}

export function useSidebarFilters(): Filters {
  const filters = use(FiltersContext);
  if (!filters) throw new Error("useSidebarFilters needs a SidebarFiltersProvider");
  return filters;
}

// A link to a part of the manager that sets the sidebar to show just that part: the toggles in
// `filters` take the values given there, the others stay as they are.
export function FilterLink({
  filters,
  onClick,
  ...props
}: LinkProps & { filters: Partial<Toggles> }) {
  const { setToggles } = useSidebarFilters();
  return (
    <Link
      {...props}
      onClick={(event) => {
        setToggles((current) => ({ ...current, ...filters }));
        onClick?.(event);
      }}
    />
  );
}

// The sidebar toggles that show just a perspective's things.
export const perspectiveFilters: Record<Perspective, Pick<Toggles, "shacl" | "owl">> = {
  shapes: { shacl: true, owl: false },
  knowledge: { shacl: false, owl: true },
};

// The sidebar toggles that show just one origin of a perspective's things.
export const originFilters = (perspective: Perspective, origin: Origin): Toggles => ({
  ...perspectiveFilters[perspective],
  managed: origin === "managed",
  imported: origin === "imported",
});
