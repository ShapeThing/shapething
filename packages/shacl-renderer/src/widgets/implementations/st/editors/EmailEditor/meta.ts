import type { WidgetMeta } from "@/widgets/types.ts";

// Whether the value is a link or text is readable straight off the property shape (sh:nodeKind,
// sh:datatype), so it needs no createTerm override - see defaultTermFromShape.
export default {} satisfies WidgetMeta;
