import type { WidgetMeta } from "@/widgets/types.ts";

export default {
  // Shows every value of the property in one calendar, not one calendar per value - like
  // MapViewer and ValueTableViewer.
  singleUnifiedWidget: () => true,
} satisfies WidgetMeta;
