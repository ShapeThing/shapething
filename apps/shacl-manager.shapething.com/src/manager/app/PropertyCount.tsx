import { Localized } from "@fluent/react";
import { Tooltip } from "@shapething/shacl-renderer";

// A count of properties, a class's or a shape's: its own, then the inherited ones after a "+", or
// (`total`) both together, as in a tab. Its tooltip says what each of them is.
export function PropertyCount({
  kind,
  own,
  inherited,
  total = false,
}: {
  kind: "class" | "shape";
  own: number;
  inherited: number;
  total?: boolean;
}) {
  return (
    <Tooltip
      bare
      enabled
      placement="bottom"
      className="st-property-count"
      tip={
        <>
          {total && (
            <p>
              <Localized id="property-count-total" vars={{ count: own + inherited }} />
            </p>
          )}
          <p>
            <Localized id={`property-count-${kind}-own`} vars={{ count: own }} />
          </p>
          <p>
            <Localized id={`property-count-${kind}-inherited`} vars={{ count: inherited }} />
          </p>
        </>
      }
    >
      {total ? (
        own + inherited
      ) : (
        <span>
          {own}
          {inherited > 0 && <span className="st-property-count__inherited">+ {inherited}</span>}
        </span>
      )}
    </Tooltip>
  );
}
