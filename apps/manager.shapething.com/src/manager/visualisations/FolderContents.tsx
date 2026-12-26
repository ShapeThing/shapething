import { Localized } from "@fluent/react";
import { rdf, rdfs } from "@shapething/shacl-renderer";
import { use } from "react";
import { Link } from "react-router";
import { resourcePath } from "../app/paths.ts";
import { itemKindMessage, TypeMark } from "../app/SubjectHeading.tsx";
import { useStored } from "../app/storage.ts";
import { useBestByLanguage, useTermLabel } from "../app/termLabel.ts";
import { useDataModel } from "../data-model/dataModelContext.ts";
import { termKey, type Resource } from "../data-model/rdf.ts";
import { termToSegment } from "../data-model/segments.ts";
import { useShapesGraphs } from "../hierarchy/shapesGraphs.ts";
import { contentsOf } from "./folders.ts";
import { NewItemButton } from "./NewItemButton.tsx";
import "./folderContents.css";

const layouts = ["table", "grid"] as const;
type FolderLayout = (typeof layouts)[number];

const parseLayout = (stored: string | null): FolderLayout =>
  layouts.find((layout) => layout === stored) ?? "table";

// What is in a folder, on its page: each with its mark, its name and what it is about, in a table or as
// cards. Which one is remembered, for all folders of the graph.
export function FolderContents({ folder }: { folder: Resource }) {
  const dataModel = useDataModel();
  const { store } = dataModel;
  const shapes = useShapesGraphs();
  const shapesGraph = shapes && use(shapes);
  const termLabel = useTermLabel();
  const bestByLanguage = useBestByLanguage();
  const [layout, setLayout] = useStored("st-folder-layout", parseLayout, String);

  const items = contentsOf(store, folder, termLabel).map(({ term, label }) => {
    const types = store.getQuads(term, rdf("type")).map(({ object }) => object as Resource);
    const about = bestByLanguage(store.getQuads(term, rdfs("comment")).map(({ object }) => object));
    const kind = types.map(itemKindMessage).find((message) => message !== undefined);
    return {
      key: termKey(term),
      marks: types.map((type) => <TypeMark key={type.value} type={type} />),
      link: (
        <Link to={resourcePath(termToSegment(term, dataModel))} title={term.value}>
          {label}
        </Link>
      ),
      kind: kind && <Localized id={kind} />,
      description: about?.termType === "Literal" && (
        <span lang={about.language || undefined}>{about.value}</span>
      ),
    };
  });
  return (
    <section className="st-folder">
      <header className="st-manager__section-header">
        <h3>
          <Localized id="folder-contents" />
        </h3>
        {items.length > 0 && (
          <div className="st-folder__layouts">
            {layouts.map((each) => (
              <Localized
                key={each}
                id={`folder-as-${each}`}
                attrs={{ title: true, "aria-label": true }}
              >
                <button
                  type="button"
                  aria-pressed={layout === each}
                  onClick={() => setLayout(each)}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path
                      d={
                        each === "table"
                          ? "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14"
                          : "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"
                      }
                    />
                  </svg>
                </button>
              </Localized>
            ))}
          </div>
        )}
        {shapesGraph && <NewItemButton shapesGraph={shapesGraph} />}
      </header>
      {items.length === 0 ? (
        <p>
          <Localized id="folder-empty" />
        </p>
      ) : layout === "table" ? (
        <div className="st-folder__table">
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <Localized id="folder-name" />
                </th>
                <th scope="col">
                  <Localized id="folder-type" />
                </th>
                <th scope="col">
                  <Localized id="folder-description" />
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ key, marks, link, kind, description }) => (
                <tr key={key}>
                  <td>
                    {marks}
                    {link}
                  </td>
                  <td>{kind}</td>
                  <td>{description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="st-folder__grid">
          {items.map(({ key, marks, link, kind, description }) => (
            <li key={key}>
              <span className="st-folder__kind">
                {marks}
                {kind}
              </span>
              {link}
              {description}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
