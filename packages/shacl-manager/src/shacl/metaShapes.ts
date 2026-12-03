import { metaShapes } from "../app/MetaView.tsx";
import prefixes from "../app/shapes/prefixes.ttl?raw";
import shapeLayout from "./shapes/shape.edit.ttl?raw";
import shape from "./shapes/shape.ttl?raw";
import propertyLayout from "./shapes/property.edit.ttl?raw";
import property from "./shapes/property.ttl?raw";
import queryLayout from "./shapes/query.edit.ttl?raw";
import query from "./shapes/query.ttl?raw";
import ruleLayout from "./shapes/rule.edit.ttl?raw";
import rule from "./shapes/rule.ttl?raw";
import { managerWidgets } from "../app/widgets.ts";

const base = "http://shapething.com/shacl-manager";

// The property form's Editor field offers every editor the renderer ships (see meta:editor in
// property.ttl), read from the widget registry so a new editor shows up without editing turtle.
const editorIris = [
  ...new Set(Object.values(managerWidgets.editors).map((e) => e.widget.value)),
].sort();
const editorChoices = `<${base}/property-meta#editor> <http://www.w3.org/ns/shacl#in> ( ${editorIris.map((iri) => `<${iri}>`).join(" ")} ) .`;

export const shaclMeta = {
  shape: metaShapes(shape, shapeLayout, `${base}/meta#shape`),
  property: metaShapes(
    `${property}\n${editorChoices}`,
    propertyLayout,
    `${base}/property-meta#shape`,
  ),
  query: metaShapes(`${query}\n${prefixes}`, queryLayout, `${base}/query-meta#shape`),
  rule: metaShapes(`${rule}\n${prefixes}`, ruleLayout, `${base}/rule-meta#shape`),
};
