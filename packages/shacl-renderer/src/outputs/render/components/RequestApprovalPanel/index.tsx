import { Localized } from "@fluent/react";
import { decideOrigin, useRequestGuard } from "@/helpers/requestGuard.ts";
import "./style.css";

/**
 * Asks the user for the origins the renderer wants to contact (Environment
 * .enableExternalRequestApproval, helpers/requestGuard.ts): each with the number of requests
 * waiting for it, Allow and Block. Not modal: the form goes on loading what it can meanwhile.
 * Shown by one renderer on the page only, the first one with the setting.
 */
export default function RequestApprovalPanel({ rendererId }: { rendererId: string }) {
  const { activeRenderers, pending: origins } = useRequestGuard();
  if (activeRenderers[0] !== rendererId || origins.length === 0) return null;

  return (
    <section className="st-request-approval" aria-labelledby={`${rendererId}-request-approval`}>
      <Localized id="request-approval-title">
        <h2 className="st-request-approval__title" id={`${rendererId}-request-approval`}>
          This page wants to load content from other websites
        </h2>
      </Localized>
      <Localized id="request-approval-description">
        <p className="st-request-approval__description">
          Those websites can see that you are viewing this page. Only allow the ones you trust.
        </p>
      </Localized>
      <ul className="st-request-approval__origins">
        {origins.map(([origin, count]) => (
          <li key={origin} className="st-request-approval__origin">
            <span className="st-request-approval__host" title={origin}>
              {new URL(origin).host}
            </span>
            <Localized id="request-approval-count" vars={{ count }}>
              <span className="st-request-approval__count">{`${count} requests`}</span>
            </Localized>
            <Localized id="request-approval-allow">
              <button
                type="button"
                className="st-button st-button--primary"
                onClick={() => decideOrigin(origin, "allow")}
              >
                Allow
              </button>
            </Localized>
            <Localized id="request-approval-deny">
              <button
                type="button"
                className="st-button"
                onClick={() => decideOrigin(origin, "deny")}
              >
                Block
              </button>
            </Localized>
          </li>
        ))}
      </ul>
    </section>
  );
}
