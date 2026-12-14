// The demo of a profile showcase (ProfileShowcase.astro): a resource in a form read from an
// application profile, in the edit mode.
import { ShaclRenderer, makeReactive } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory, Parser } from "n3";
import { RdfStore } from "rdf-stores";
import { useEffect, useMemo, useState } from "react";

const { namedNode } = DataFactory;

export type ProfileDemoProps = {
  // The profile, and the files with how this site shows it: all merged into the shapes graph.
  shapes: string[];
  // The Turtle file with the data, and the resource in it the form is for.
  data: string;
  focusNode: string;
  // The node shapes of the form: more than one when a profile builds on another, such as a national
  // profile whose shapes only add to the European ones.
  nodeShapes: string[];
  interfaceLanguage?: string;
  contentLanguage?: string;
  contentLanguages?: string[];
};

async function loadStore(data: string) {
  const url = new URL(data, location.href);
  const turtle = await (await fetch(url)).text();
  const store = RdfStore.createDefault();
  for (const quad of new Parser({ baseIRI: url.href }).parse(turtle)) store.addQuad(quad);
  return makeReactive(store);
}

export default function ProfileDemo({
  shapes,
  data,
  focusNode,
  nodeShapes,
  interfaceLanguage,
  contentLanguage,
  contentLanguages,
}: ProfileDemoProps) {
  const [store, setStore] = useState<RdfStore>();

  const shapesGraph = useMemo(() => shapes.map((url) => new URL(url, location.href)), [shapes]);

  useEffect(() => {
    let cancelled = false;
    loadStore(data).then((loaded) => {
      if (!cancelled) setStore(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [data]);

  return (
    <div className="profile-demo">
      {store ? (
        <ShaclRenderer
          mode="edit"
          enableInterfaceLanguageSwitcher={false}
          enableWidgetSwitching={false}
          interfaceLanguage={interfaceLanguage}
          contentLanguage={contentLanguage}
          contentLanguages={contentLanguages}
          shapesGraph={shapesGraph}
          // Profiles import the vocabularies they use, whose servers a browser often may not fetch
          // from (no CORS). The profile itself has every label and rule the form needs.
          enableOwlImports={false}
          dataGraph={store}
          focusNode={namedNode(focusNode)}
          nodeShapes={nodeShapes.map((iri) => namedNode(iri))}
        />
      ) : (
        <p className="profile-demo__loading">Loading the profile…</p>
      )}
    </div>
  );
}
