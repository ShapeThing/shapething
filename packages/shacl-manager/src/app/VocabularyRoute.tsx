import { Navigate } from "react-router";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import { DATA_MODEL_PATH } from "./DataModelPage.tsx";
import { KeepAliveOutlet } from "./KeepAliveOutlet.tsx";

// Where the manager opens: Shapes, else Knowledge, else the data model's page to type it.
export function Home() {
  const { owl, shacl } = useVocabularies();
  const to = shacl ? "/shapes/managed" : owl ? "/knowledge/managed" : DATA_MODEL_PATH;
  return <Navigate to={to} replace />;
}

// A perspective's pages, only when the data model is what they are about: an owl:Ontology for
// Knowledge, a sh:ShapesGraph for Shapes. Otherwise to wherever the manager opens.
export function VocabularyRoute({ vocabulary }: { vocabulary: keyof Vocabularies }) {
  const vocabularies = useVocabularies();
  return vocabularies[vocabulary] ? <KeepAliveOutlet /> : <Home />;
}
