import { useLocalization } from "@fluent/react";
import type { BCP47 } from "@shapething/shacl-renderer";
import { Suspense, useDeferredValue, useState } from "react";
import { createPortal } from "react-dom";
import { HelpDialog } from "../../about/HelpDialog.tsx";
import { L10nProvider } from "../../l10n/L10nProvider.tsx";
import type { GraphLink } from "../graphLink.ts";
import { SearchButton, SearchPalette, withTopics } from "./SearchPalette.tsx";
import { useDatasetResults, type SearchedDataset } from "./useDatasetResults.ts";

export type DatasetSearchProps = {
  dataset: SearchedDataset;
  // Where the results lead.
  graphLink: GraphLink;
  // Most preferred first.
  languages: BCP47[];
};

// The search button over all graphs of the host's, for a host that lists them, outside the manager itself:
// the same dialog as in a graph (Search), also by Ctrl+K.
export function DatasetSearch(props: DatasetSearchProps) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<string>();
  return (
    <Suspense>
      <L10nProvider languages={props.languages}>
        <SearchButton message="search-open-dataset" onOpen={() => setOpen(true)} />
        {open &&
          createPortal(
            <DatasetSearchDialog {...props} onTopic={setTopic} onClose={() => setOpen(false)} />,
            document.body,
          )}
        {topic &&
          createPortal(
            <HelpDialog
              topic={topic}
              languages={props.languages}
              onClose={() => setTopic(undefined)}
            />,
            document.body,
          )}
      </L10nProvider>
    </Suspense>
  );
}

function DatasetSearchDialog({
  dataset,
  graphLink,
  languages,
  onTopic,
  onClose,
}: DatasetSearchProps & { onTopic: (id: string) => void; onClose: () => void }) {
  const { l10n } = useLocalization();
  const [text, setText] = useState("");
  const query = useDeferredValue(text);
  const results = useDatasetResults(dataset, query, languages, (graph, page) =>
    graphLink(graph, page)?.open(),
  );
  return (
    <SearchPalette
      message="search-input-dataset"
      text={text}
      onText={setText}
      query={query}
      results={results && withTopics(query, l10n, results, onTopic)}
      hasWideSources
      onClose={onClose}
    />
  );
}
