import { createResizer } from "./Resizer.tsx";

const fallbackMin = 392;

// The page can ask for a wider minimum in --st-sidebar-min-width, in px or rem; CSS holds to it
// as well, this keeps the drag from going below it.
function minWidth() {
  const root = document.documentElement;
  const value = getComputedStyle(root).getPropertyValue("--st-sidebar-min-width").trim();
  const number = parseFloat(value);
  if (!number) return fallbackMin;
  if (value.endsWith("rem")) return number * parseFloat(getComputedStyle(root).fontSize);
  return value.endsWith("px") ? number : fallbackMin;
}

// The sidebar's width lives in --st-sidebar-width, so the manager's grid and any chrome around it
// that lines up with the sidebar follow along.
export const SidebarResizer = createResizer({
  property: "--st-sidebar-width",
  storageKey: "st-sidebar-width",
  min: minWidth,
  // Up to 80% of the window, so some of the page always stays in view.
  max: () => window.innerWidth * 0.8,
  label: "resize-sidebar",
});

// The data graph's filters' column (DataSidebar's FacetsColumn), in --st-facets-width, as the
// sidebar's.
export const FacetsResizer = createResizer({
  property: "--st-facets-width",
  storageKey: "st-facets-width",
  min: () => 14 * parseFloat(getComputedStyle(document.documentElement).fontSize),
  max: () => window.innerWidth * 0.4,
  label: "resize-facets",
});

// A saved query's text beside its results (SavedQuery), in --st-query-width; half of the page by
// default. The page's CSS keeps room for the results.
export const QueryResizer = createResizer({
  property: "--st-query-width",
  storageKey: "st-query-width",
  min: () => 20 * parseFloat(getComputedStyle(document.documentElement).fontSize),
  max: () => window.innerWidth * 0.8,
  label: "resize-query",
});
