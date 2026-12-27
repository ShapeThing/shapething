import type { NamedNode } from "@rdfjs/types";
import { factory } from "@/helpers/factory.ts";
import { rdf, sh } from "@/helpers/namespaces.ts";
import { useAutoFocusRef } from "@/outputs/render/hooks/useAutoFocusRef.ts";
import { useDeferredInput } from "@/outputs/render/hooks/useDeferredInput.ts";
import type { WidgetProps } from "@/widgets/types.ts";
import { addressFromTerm, termFromAddress } from "./email.ts";

/**
 * An email address, typed as such: where the property holds IRIs (vcard:hasEmail, foaf:mbox) it is
 * stored as the mailto: link those ask for, without the user having to know (see email.ts).
 */
export default function EmailEditor({ shape, term, setTerm, labelledBy, autoFocus }: WidgetProps) {
  const isLink = term.termType === "NamedNode";
  const declared = shape.get(sh("datatype"));
  const datatype =
    declared && !declared.equals(rdf("langString")) ? (declared as NamedNode) : undefined;

  const { localValue, onChange, onBlur } = useDeferredInput(
    factory.literal(addressFromTerm(term)),
    (typed: string) => setTerm(termFromAddress(typed, isLink, datatype)),
  );
  const ref = useAutoFocusRef<HTMLInputElement>(autoFocus);

  return (
    <input
      ref={ref}
      type="email"
      className="st-input"
      autoComplete="email"
      value={localValue}
      onChange={onChange}
      onBlur={onBlur}
      // About the stored value: of a link that is with mailto:, which isn't what is typed here.
      pattern={isLink ? undefined : shape.get(sh("pattern"))?.source}
      minLength={isLink ? undefined : shape.get(sh("minLength"))}
      maxLength={isLink ? undefined : shape.get(sh("maxLength"))}
      aria-labelledby={labelledBy}
    />
  );
}
