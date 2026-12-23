import { useLocalization } from "@fluent/react";
import { xsd } from "@/helpers/namespaces.ts";
import { termToJsValue } from "@/helpers/termToJsValue.ts";
import type { WidgetProps } from "@/widgets/types.ts";

export default function LiteralViewer({ term }: WidgetProps) {
  const { l10n } = useLocalization();
  // The one datatype whose lexical form is English words.
  const isBoolean = term.termType === "Literal" && term.datatype.equals(xsd("boolean"));
  const text = !isBoolean
    ? term.value
    : termToJsValue(term)
      ? l10n.getString("literal-viewer-true", undefined, "true")
      : l10n.getString("literal-viewer-false", undefined, "false");

  return <span className="st-literal-viewer">{text}</span>;
}
