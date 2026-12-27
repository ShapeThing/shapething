import type { CSSProperties } from "react";

// The icon a graph gives itself (graphIcon), in the colour of the text around it: decoration beside its
// name. One that Iconify doesn't have shows nothing.
export function GraphIcon({ icon }: { icon: string }) {
  const url = `https://api.iconify.design/${icon.replace(":", "/")}.svg`;
  return (
    <span
      className="st-graph-icon"
      style={{ "--icon": `url("${url}")` } as CSSProperties}
      aria-hidden="true"
    />
  );
}
