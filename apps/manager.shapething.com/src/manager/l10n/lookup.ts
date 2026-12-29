const withoutLastSubtag = (range: string): string => {
  const subtags = range.split("-").slice(0, -1);
  // A single letter or digit only introduces what follows it ("zh-Hant-x-private"): it goes along.
  if (subtags.at(-1)?.length === 1) subtags.pop();
  return subtags.join("-");
};

// The one of `tags` that fits the preferred `ranges` best, by the lookup of RFC 4647 (section 3.4):
// each range in turn, most preferred first, shortened from its end until a tag matches. A tag also
// answers to its own shorter forms, as the RFC leaves to who offers the tags: "nl" finds "nl-NL".
// Undefined when nothing matches; the default is the caller's.
export function lookupLanguage<T extends string>(
  ranges: readonly string[],
  tags: readonly T[],
): T | undefined {
  for (const preferred of ranges) {
    // "*" says nothing about which language, and is skipped in a lookup.
    if (preferred === "*") continue;
    for (let range = preferred.toLowerCase(); range; range = withoutLastSubtag(range)) {
      const match =
        tags.find((tag) => tag.toLowerCase() === range) ??
        tags.find((tag) => tag.toLowerCase().startsWith(`${range}-`));
      if (match) return match;
    }
  }
  return undefined;
}
