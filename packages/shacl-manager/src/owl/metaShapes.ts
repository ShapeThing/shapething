import { metaShapes } from "../app/MetaView.tsx";
import axioms from "./shapes/axioms.ttl?raw";
import classLayout from "./shapes/class.edit.ttl?raw";
import cls from "./shapes/class.ttl?raw";
import classExpression from "./shapes/classExpression.ttl?raw";
import individualLayout from "./shapes/individual.edit.ttl?raw";
import individual from "./shapes/individual.ttl?raw";
import propertyLayout from "./shapes/property.edit.ttl?raw";
import property from "./shapes/property.ttl?raw";

const base = "http://shapething.com/shacl-manager";

export const owlMeta = {
  // A class stays a class; a property's type also holds its characteristics, so it stays open.
  class: metaShapes(
    `${cls}\n${classExpression}\n${axioms}`,
    classLayout,
    `${base}/owl-meta#class`,
    {
      fixedType: true,
    },
  ),
  property: metaShapes(
    `${property}\n${classExpression}\n${axioms}`,
    propertyLayout,
    `${base}/owl-property-meta#property`,
  ),
  individual: metaShapes(
    `${individual}\n${classExpression}\n${axioms}`,
    individualLayout,
    `${base}/owl-individual-meta#individual`,
  ),
};
