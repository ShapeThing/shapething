import { Navigate } from "react-router";
import { useVocabularies, type Vocabularies } from "../data-model/vocabularies.ts";
import { KeepAliveOutlet } from "./KeepAliveOutlet.tsx";

// A perspective's pages, only when the data model is what they are about: an owl:Ontology for
// Knowledge, a sh:ShapesGraph for Shapes. Otherwise to the manager's start page, the data model's
// overview.
export function VocabularyRoute({ vocabulary }: { vocabulary: keyof Vocabularies }) {
  const vocabularies = useVocabularies();
  return vocabularies[vocabulary] ? <KeepAliveOutlet /> : <Navigate to="/" replace />;
}
