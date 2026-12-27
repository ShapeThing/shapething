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
import { defaultWidgets } from "@shapething/shacl-renderer";

const base = "http://shapething.com/manager";

// The property form's Editor and Viewer fields offer every editor and viewer the renderer ships
// (see meta:editor and meta:viewer in property.ttl), read from the widget registry so a new widget
// shows up without editing turtle.
const choices = (field: string, widgets: Record<string, { widget: { value: string } }>) => {
  const iris = [...new Set(Object.values(widgets).map((w) => w.widget.value))].sort();
  return `<${base}/property-meta#${field}> <http://www.w3.org/ns/shacl#in> ( ${iris.map((iri) => `<${iri}>`).join(" ")} ) .`;
};
const widgetChoices = `${choices("editor", defaultWidgets.editors)}\n${choices("viewer", defaultWidgets.viewers)}`;

// A shape, query or rule is the kind it is: its type shows in the form but doesn't change.
const fixed = { fixedType: true };

export const shaclMeta = {
  // With the property form: a logical constraint's members (sh:or…) are shown with it.
  shape: metaShapes(
    `${shape}\n${property}\n${widgetChoices}`,
    shapeLayout,
    `${base}/meta#shape`,
    fixed,
  ),
  property: metaShapes(
    `${property}\n${widgetChoices}`,
    propertyLayout,
    `${base}/property-meta#propertyShape`,
    fixed,
  ),
  query: metaShapes(`${query}\n${prefixes}`, queryLayout, `${base}/query-meta#shape`, fixed),
  rule: metaShapes(`${rule}\n${prefixes}`, ruleLayout, `${base}/rule-meta#shape`, fixed),
};
