import { createContext, use, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import type { Origin, Perspective } from "./paths.ts";
import { useStored } from "./storage.ts";

// What the sidebar shows, each toggled on its own: knowledge (OWL classes) and shapes (SHACL shapes
// and groups), from the data model itself (managed) and from its imports, current or deprecated
// terms (see deprecated.ts), here and in a class's property list, and classes with or without a
// shape targeting them.
export type Toggles = {
  owl: boolean;
  shacl: boolean;
  managed: boolean;
  imported: boolean;
  current: boolean;
  deprecated: boolean;
  shaped: boolean;
  unshaped: boolean;
};
export type Toggle = keyof Toggles;

const defaultToggles: Toggles = {
  owl: true,
  shacl: true,
  managed: true,
  imported: false,
  current: true,
  deprecated: false,
  shaped: true,
  unshaped: true,
};
// The rows of filter chips, each shown only when the settings say so (SidebarSettings): what kind
// (owl, shacl), where from (managed, imported), the profile (shaped, unshaped), the status (current,
// deprecated), the imports and the prefixes. A row that isn't shown doesn't filter either: its
// toggles take their defaults, and no import or prefix is hidden.
// The search field counts as one too: hidden, it doesn't filter.
export type FilterRow = "search" | "show" | "from" | "profile" | "imports" | "prefixes" | "status";
export const filterRows: FilterRow[] = [
  "search",
  "show",
  "from",
  "profile",
  "imports",
  "prefixes",
  "status",
];

const rowToggles: Partial<Record<FilterRow, Toggle[]>> = {
  show: ["owl", "shacl"],
  from: ["managed", "imported"],
  profile: ["shaped", "unshaped"],
  status: ["current", "deprecated"],
};

// Which filter rows (and the search field) a place shows, and whether the sidebar has the Graph tab
// next to Hierarchy.
export type SidebarSettings = Record<FilterRow, boolean> & { graph: boolean };
export type SidebarSetting = keyof SidebarSettings;

// The places with filters, each with its own toggles and settings: the sidebar, the property list
// of a class and that of a shape. A property list has no Show row (every row is a property) and no
// Graph tab; a shape's has no Profile row either (every row is a property shape).
export type FilterScope = "sidebar" | "properties" | "shapeProperties";

const defaultSettings: Record<FilterScope, SidebarSettings> = {
  sidebar: {
    search: true,
    show: true,
    from: true,
    profile: false,
    imports: false,
    prefixes: false,
    status: false,
    graph: true,
  },
  properties: {
    search: true,
    show: false,
    from: false,
    profile: false,
    imports: false,
    prefixes: false,
    status: true,
    graph: false,
  },
  shapeProperties: {
    search: true,
    show: false,
    from: false,
    profile: false,
    imports: false,
    prefixes: false,
    status: true,
    graph: false,
  },
};

// The settings as last set, per browser and data model; anything missing or unreadable takes its
// default.
const settingsParser =
  (defaults: SidebarSettings) =>
  (raw: string | null): SidebarSettings => {
    try {
      const stored: unknown = JSON.parse(raw ?? "{}");
      const next = { ...defaults };
      for (const key of Object.keys(next) as SidebarSetting[]) {
        const value = (stored as Partial<Record<SidebarSetting, unknown>>)?.[key];
        if (typeof value === "boolean") next[key] = value;
      }
      return next;
    } catch {
      return defaults;
    }
  };

const parseSettings: Record<FilterScope, (raw: string | null) => SidebarSettings> = {
  sidebar: settingsParser(defaultSettings.sidebar),
  properties: settingsParser(defaultSettings.properties),
  shapeProperties: settingsParser(defaultSettings.shapeProperties),
};

const serializeSettings = (settings: SidebarSettings) => JSON.stringify(settings);

// The toggles that filter: the rows that aren't shown at their defaults.
// What a row that isn't shown lets through: everything, but for Status, which keeps deprecated
// terms out of sight unless its row asks for them.
const unfilteredToggles: Toggles = {
  owl: true,
  shacl: true,
  managed: true,
  imported: true,
  current: true,
  deprecated: false,
  shaped: true,
  unshaped: true,
};

function effectiveToggles(toggles: Toggles, settings: SidebarSettings): Toggles {
  const next = { ...toggles };
  for (const row of filterRows) {
    if (settings[row]) continue;
    for (const key of rowToggles[row] ?? []) next[key] = unfilteredToggles[key];
  }
  return next;
}

// The toggles as last set, per browser and data model; anything missing or unreadable takes its
// default.
const togglesParser =
  (defaults: Toggles) =>
  (raw: string | null): Toggles => {
    try {
      const stored: unknown = JSON.parse(raw ?? "{}");
      const next = { ...defaults };
      for (const key of Object.keys(next) as Toggle[]) {
        const value = (stored as Partial<Record<Toggle, unknown>>)?.[key];
        if (typeof value === "boolean") next[key] = value;
      }
      return next;
    } catch {
      return defaults;
    }
  };

// The sidebar starts on the data model's own terms; a class's property list with everything it
// has, most of which a class usually inherits from its imports.
const parseToggles: Record<FilterScope, (raw: string | null) => Toggles> = {
  sidebar: togglesParser(defaultToggles),
  properties: togglesParser({ ...defaultToggles, imported: true }),
  shapeProperties: togglesParser({ ...defaultToggles, imported: true }),
};

const serializeToggles = (toggles: Toggles) => JSON.stringify(toggles);

// The prefixes turned off, by mark key, and the imports turned off, by graph IRI: what isn't
// stored shows, so a new prefix or import starts on.
export type Hidden = { prefixes: string[]; imports: string[] };
export type HiddenKind = keyof Hidden;

function parseHidden(raw: string | null): string[] {
  try {
    const stored: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(stored) ? stored.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

const serializeHidden = (hidden: string[]) => JSON.stringify(hidden);

export type Filters = {
  // What filters: the toggles of the rows shown, the others at their defaults.
  toggles: Toggles;
  setToggles: (update: (current: Toggles) => Toggles) => void;
  // What filters: the prefixes and imports turned off, none for a row the settings hide.
  hidden: Hidden;
  // One prefix or import on or off; all of `items` on when any is off, otherwise all off.
  toggleHidden: (kind: HiddenKind, item: string) => void;
  toggleAllHidden: (kind: HiddenKind, items: string[]) => void;
  settings: SidebarSettings;
  setSettings: (update: (current: SidebarSettings) => SidebarSettings) => void;
};

const FiltersContext = createContext<Filters | undefined>(undefined);

// One place's toggles, settings and hidden prefixes and imports, per browser and data model.
export function useFilterState(scope: FilterScope): Filters {
  const [toggles, setToggles] = useStored(
    `st-${scope}-filters`,
    parseToggles[scope],
    serializeToggles,
  );
  const [settings, setSettings] = useStored(
    `st-${scope}-settings`,
    parseSettings[scope],
    serializeSettings,
  );
  const [hiddenPrefixes, setHiddenPrefixes] = useStored(
    `st-${scope}-hidden-prefixes`,
    parseHidden,
    serializeHidden,
  );
  const [hiddenImports, setHiddenImports] = useStored(
    `st-${scope}-hidden-imports`,
    parseHidden,
    serializeHidden,
  );
  const setHidden = { prefixes: setHiddenPrefixes, imports: setHiddenImports };
  const toggleHidden = (kind: HiddenKind, item: string) =>
    setHidden[kind]((current) =>
      current.includes(item) ? current.filter((other) => other !== item) : [...current, item],
    );
  const toggleAllHidden = (kind: HiddenKind, items: string[]) =>
    setHidden[kind]((current) =>
      items.some((item) => current.includes(item))
        ? current.filter((item) => !items.includes(item))
        : [...new Set([...current, ...items])],
    );
  const hidden = {
    prefixes: settings.prefixes ? hiddenPrefixes : [],
    imports: settings.imports ? hiddenImports : [],
  };
  return {
    toggles: effectiveToggles(toggles, settings),
    setToggles,
    hidden,
    toggleHidden,
    toggleAllHidden,
    settings,
    setSettings,
  };
}

// The sidebar's filters, held above it so a page can set them (FilterLink).
export function SidebarFiltersProvider({ children }: { children: ReactNode }) {
  return <FiltersContext value={useFilterState("sidebar")}>{children}</FiltersContext>;
}

// Another place's filters (useFilterState) for what it holds: its chips, its list and the button
// for its settings read them with useFilters.
export function FiltersScope({ value, children }: { value: Filters; children: ReactNode }) {
  return <FiltersContext value={value}>{children}</FiltersContext>;
}

// The filters of the place a component is in: the sidebar's, unless a FiltersScope says otherwise.
export function useFilters(): Filters {
  const filters = use(FiltersContext);
  if (!filters) throw new Error("useFilters needs a SidebarFiltersProvider");
  return filters;
}

// A link to a part of the manager that sets the sidebar to show just that part: the toggles in
// `filters` take the values given there, the others stay as they are. Those of a row the settings
// hide are set too, but don't filter until it is shown.
export function FilterLink({
  filters,
  onClick,
  ...props
}: LinkProps & { filters: Partial<Toggles> }) {
  const { setToggles } = useFilters();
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
export const originFilters = (
  perspective: Perspective,
  origin: Origin,
): Omit<Toggles, "current" | "deprecated" | "shaped" | "unshaped"> => ({
  ...perspectiveFilters[perspective],
  managed: origin === "managed",
  imported: origin === "imported",
});
