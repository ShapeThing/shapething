import { Localized } from "@fluent/react";
import "./style.css";

/** Previous and next below a table of more rows than one page shows; nothing for a single page. */
export default function TablePager({
  offset,
  pageSize,
  total,
  goTo,
}: {
  offset: number;
  pageSize: number;
  total: number;
  goTo: (offset: number) => void;
}) {
  if (total <= pageSize) return null;
  const end = Math.min(offset + pageSize, total);
  return (
    <nav className="st-table-mode__pager">
      <Localized id="table-previous-page">
        <button
          type="button"
          className="st-button"
          disabled={offset === 0}
          onClick={() => goTo(Math.max(0, offset - pageSize))}
        >
          Previous
        </button>
      </Localized>
      <Localized id="table-page-range" vars={{ start: offset + 1, end, total }}>
        <span className="st-table-mode__range">{`${offset + 1}–${end} of ${total}`}</span>
      </Localized>
      <Localized id="table-next-page">
        <button
          type="button"
          className="st-button"
          disabled={end >= total}
          onClick={() => goTo(offset + pageSize)}
        >
          Next
        </button>
      </Localized>
    </nav>
  );
}
