// The live example on the page of a widget (WidgetPage.astro): the fixture of the widget's first
// story, rendered with the shapes and the data it holds, <#shape> and <#data>.
import { ShaclRenderer } from "@shapething/shacl-renderer";
import "@shapething/shacl-renderer/style.css";
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

type Props = {
  // The URL the fixture is served at, relative to the page.
  fixture: string;
  mode: "edit" | "view" | "facet";
  generatesMissingShapes: boolean;
};

export default function WidgetExample({ fixture, mode, generatesMissingShapes }: Props) {
  const url = new URL(fixture, location.href);
  return (
    <ShaclRenderer
      mode={mode}
      enableInterfaceLanguageSwitcher={false}
      enableWidgetSwitching={false}
      enableMissingShapesGeneration={generatesMissingShapes}
      shapesGraph={url}
      dataGraph={url}
      focusNode={namedNode(new URL("#data", url).href)}
      nodeShapes={[namedNode(new URL("#shape", url).href)]}
    />
  );
}
