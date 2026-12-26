import type { Term } from "@rdfjs/types";
import { factory } from "../data-model/rdf.ts";

const numeric =
  /#(integer|decimal|double|float|(non|positive|negative|unsigned)?\w*(Integer|Int|Long|Short|Byte)|int|long|short|byte)$/;

export const isNumber = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && numeric.test(term.datatype.value);

// A point in time: a date, with or without the time of the day, or only its month or its year.
export const isDate = (term: Term | undefined): boolean =>
  term?.termType === "Literal" &&
  /#(date|dateTime|dateTimeStamp|gYearMonth|gYear)$/.test(term.datatype.value) &&
  /^\d{4}/.test(term.value);

// A date with a day, which a calendar needs.
export const isDay = (term: Term | undefined): boolean =>
  isDate(term) && /^\d{4}-\d{2}-\d{2}/.test(term!.value);

export const isGeo = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && /#(wktLiteral|geoJSONLiteral)$/.test(term.datatype.value);

export const isText = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && /#(string|langString)$/.test(term.datatype.value);

export const iconify = factory.namedNode("https://iconify.design");

// The name of an icon, as st:IconifyEditor writes it, or as a text a query makes: mdi:home.
export const isIcon = (term: Term | undefined): boolean =>
  term?.termType === "Literal" &&
  (term.datatype.equals(iconify) || (isText(term) && /^[a-z\d-]+:[a-z\d-]+$/.test(term.value)));

// The address of an image: that it is one only shows when it is loaded.
export const isImage = (term: Term | undefined): boolean =>
  term?.termType === "NamedNode" ||
  (term?.termType === "Literal" &&
    (term.datatype.value.endsWith("#anyURI") ||
      (isText(term) && /^https?:\/\/\S+$/.test(term.value))));

// A colour as st:ColorEditor writes it is a node of its own, with a hue, a saturation and a lightness.
export const isColorNode = (term: Term): boolean => term.termType === "BlankNode";

// That, or a text such as #3b82f6 or hsl(217 91% 60%).
export const isColor = (term: Term | undefined): boolean =>
  term !== undefined &&
  (isColorNode(term) ||
    (isText(term) &&
      /^(#[\da-f]{3,8}|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(.+\))$/i.test(term.value)));
