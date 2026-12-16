import { Localized } from "@fluent/react";
import { useId } from "react";
import { useFilters, type SidebarSetting } from "./sidebarFilters.tsx";

// The message id of each setting's label, with its .title.
const labels: Record<SidebarSetting, string> = {
  search: "filter-setting-search",
  show: "filter-setting-show",
  from: "filter-setting-from",
  profile: "filter-setting-profile",
  imports: "filter-setting-imports",
  prefixes: "filter-setting-prefixes",
  status: "filter-setting-status",
  graph: "filter-setting-graph",
};

// A button opening which filters a place shows (`filters`) and, for the sidebar, which views
// (`views`), for the place's own filters (useFilters). Kept per browser, like the filters
// themselves; not part of the data model. `label` and `description` are message ids, the label
// with .aria-label and .title. A popover placed under the button by CSS anchor positioning, as
// ActionsMenu's.
export function FilterSettingsButton({
  label,
  description,
  filters,
  views = [],
}: {
  label: string;
  description: string;
  filters: SidebarSetting[];
  views?: SidebarSetting[];
}) {
  const id = useId();
  return (
    <>
      <Localized id={label} attrs={{ "aria-label": true, title: true }}>
        <button type="button" className="st-manager__icon-button" popoverTarget={`${id}-panel`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 6h8" />
            <path d="M16 6h4" />
            <path d="M14 4v4" />
            <path d="M4 12h2" />
            <path d="M10 12h10" />
            <path d="M8 10v4" />
            <path d="M4 18h11" />
            <path d="M19 18h1" />
            <path d="M17 16v4" />
          </svg>
        </button>
      </Localized>
      <div id={`${id}-panel`} popover="auto" className="st-filter-settings">
        <FilterSettings description={description} filters={filters} views={views} />
      </div>
    </>
  );
}

function FilterSettings({
  description,
  filters,
  views,
}: {
  description: string;
  filters: SidebarSetting[];
  views: SidebarSetting[];
}) {
  const { settings, setSettings } = useFilters();
  const id = useId();
  const checkbox = (setting: SidebarSetting) => (
    <li key={setting}>
      <label>
        <input
          type="checkbox"
          checked={settings[setting]}
          onChange={(event) => {
            const checked = event.currentTarget.checked;
            setSettings((current) => ({ ...current, [setting]: checked }));
          }}
        />
        <Localized id={labels[setting]} attrs={{ title: true }}>
          <span />
        </Localized>
      </label>
    </li>
  );

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="st-filter-settings__heading">
        <Localized id="filter-settings-filters" />
      </h3>
      <ul>{filters.map(checkbox)}</ul>
      {views.length > 0 && (
        <>
          <h3 className="st-filter-settings__heading">
            <Localized id="filter-settings-views" />
          </h3>
          <ul>{views.map(checkbox)}</ul>
        </>
      )}
      <p className="st-filter-settings__description">
        <Localized id={description} />
      </p>
    </section>
  );
}
