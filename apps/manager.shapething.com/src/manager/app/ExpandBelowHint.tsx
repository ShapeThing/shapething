import { Localized } from "@fluent/react";
import { Tooltip } from "@shapething/shacl-renderer";
import type { ReactNode } from "react";
import { expandBelowKey } from "./expandBelow.ts";
import "./expandBelowHint.css";

// Around the chevron of a tree's row: hovering it says, in the renderer's tooltip, that Ctrl +
// click opens everything below the row (see expandBelow.ts).
export function ExpandBelowHint({ children }: { children: ReactNode }) {
  return (
    <Tooltip
      bare
      enabled
      placement="top"
      className="st-expand-hint"
      tip={
        <Localized id="tree-expand-below" vars={{ key: expandBelowKey }} elems={{ kbd: <kbd /> }}>
          <span />
        </Localized>
      }
    >
      {children}
    </Tooltip>
  );
}
