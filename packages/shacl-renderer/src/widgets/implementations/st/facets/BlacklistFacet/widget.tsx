import { sh } from "@/helpers/namespaces.ts";
import AutoCompleteFacet from "@/widgets/implementations/st/facets/AutoCompleteFacet/widget.tsx";
import type { FacetWidgetProps } from "@/widgets/types.ts";
import "./style.css";

/**
 * AutoCompleteFacet the other way around: the picked values are the ones a resource must not have.
 * A resource with any of them is filtered out, one without any value on the path stays. Written as
 * `sh:not [ sh:in ( ... ) ]` (see facets/filterShape.ts). An option's count is how many resources
 * have it. No score of its own: a property shape opts in with st:facet st:BlacklistFacet.
 */
export default function BlacklistFacet(props: FacetWidgetProps) {
  return (
    <div className="st-blacklist-facet">
      <AutoCompleteFacet {...props} constraint={sh("not")} />
    </div>
  );
}
