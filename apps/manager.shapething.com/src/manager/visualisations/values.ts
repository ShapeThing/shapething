import type { Term } from "@rdfjs/types";

const numeric =
  /#(integer|decimal|double|float|(non|positive|negative|unsigned)?\w*(Integer|Int|Long|Short|Byte)|int|long|short|byte)$/;

export const isNumber = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && numeric.test(term.datatype.value);

// A point in time: a date, with or without the time of the day, or only its month or its year.
export const isDate = (term: Term | undefined): boolean =>
  term?.termType === "Literal" &&
  /#(date|dateTime|dateTimeStamp|gYearMonth|gYear)$/.test(term.datatype.value) &&
  /^\d{4}/.test(term.value);

export const isGeo = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && /#(wktLiteral|geoJSONLiteral)$/.test(term.datatype.value);

export const isText = (term: Term | undefined): boolean =>
  term?.termType === "Literal" && /#(string|langString)$/.test(term.datatype.value);
