import type { Term } from "@rdfjs/types";
import { primarySubtag } from "@/helpers/bestByLanguage.ts";
import { languageLabels } from "@/helpers/languageLabels.ts";
import type { BCP47 } from "@/types/BCP47.ts";

/**
 * Orders a property's translations for languageMode "individual", where they render side by side:
 * values without a language tag first, as they were; then the `preferred` languages in that order
 * (matched by primary subtag); then the rest alphabetically by language name in `displayLocale`,
 * so "Deutsch, English, ..." reads as a list rather than "de, en, ..." codes. Values in the same
 * language keep their order. Returns `terms` itself when nothing moves.
 */
export function sortByLanguage(terms: Term[], preferred: BCP47[], displayLocale: BCP47): Term[] {
  const languageOf = (term: Term) =>
    term.termType === "Literal" && term.language ? (term.language as BCP47) : undefined;
  const languages = [...new Set(terms.map(languageOf).filter((tag) => tag !== undefined))];
  if (languages.length < 2) return terms;

  const labels = languageLabels(languages, displayLocale);
  const collator = new Intl.Collator(displayLocale, { sensitivity: "base" });
  const rank = (language: string | undefined) => {
    if (language === undefined) return -1;
    const index = preferred.findIndex(
      (candidate) => primarySubtag(candidate) === primarySubtag(language),
    );
    return index === -1 ? preferred.length : index;
  };

  return terms
    .map((term, index) => ({ term, index, language: languageOf(term) }))
    .sort((a, b) => {
      const byRank = rank(a.language) - rank(b.language);
      if (byRank !== 0) return byRank;
      if (a.language && b.language && a.language !== b.language) {
        const byName = collator.compare(
          labels[a.language] ?? a.language,
          labels[b.language] ?? b.language,
        );
        if (byName !== 0) return byName;
        return a.language.localeCompare(b.language);
      }
      return a.index - b.index;
    })
    .map(({ term }) => term);
}
