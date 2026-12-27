import { matchingText, queryWords, searchMatches } from "../app/search/searchIndex.ts";
import { MARKUP } from "./markup.ts";
import { topics, topicTitle, type Topic } from "./topics.ts";

export type TopicMatch = {
  topic: Topic;
  title: string;
  // Its short text, when what was asked for is not in the title.
  about?: string;
  // What was asked for is in the title: this says what that is, so it goes before what is in the graph.
  isTitle: boolean;
};

// The explanations with every word of the query in their title or texts, the best match first. `textOf`: a
// message in the language of the interface.
export function searchTopics(query: string, textOf: (id: string) => string): TopicMatch[] {
  if (queryWords(query).length === 0) return [];
  const entries = topics.map((topic) => ({
    origin: "managed",
    topic,
    title: textOf(topicTitle(topic)),
    short: textOf(`about-${topic.id}-short`),
  }));
  return searchMatches(entries, query, ({ topic: { id }, title, short }) => {
    const text = [short, textOf(`about-${id}-intro`), textOf(`about-${id}-uses`)]
      .join(" ")
      .replace(MARKUP, (_, code: string | undefined, label: string) => code ?? label);
    const found = `${title} ${text}`.toLowerCase();
    return queryWords(query).every((word) => found.includes(word))
      ? { label: title, iri: "", text }
      : undefined;
  }).map(({ topic, title, short }) => {
    const about = matchingText(title, short, query);
    return { topic, title, about, isTitle: about === undefined };
  });
}
