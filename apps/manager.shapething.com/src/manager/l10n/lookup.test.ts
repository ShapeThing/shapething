import { expect, test } from "vite-plus/test";
import { lookupLanguage } from "./lookup.ts";

test("lookupLanguage - shortens a range from its end until a tag matches", () => {
  expect(lookupLanguage(["zh-Hant-CN-x-private1-private2"], ["zh", "zh-Hant"])).toBe("zh-Hant");
  expect(lookupLanguage(["nl-BE"], ["en", "nl"])).toBe("nl");
});

test("lookupLanguage - a range is tried in full before the next one", () => {
  expect(lookupLanguage(["en-US", "nl-NL"], ["nl-NL", "en-GB"])).toBe("en-GB");
  expect(lookupLanguage(["fr", "nl", "en"], ["en-GB", "nl-NL"])).toBe("nl-NL");
});

test("lookupLanguage - the same tag wins over another region, in any case", () => {
  expect(lookupLanguage(["NL-nl"], ["nl-BE", "nl-NL"])).toBe("nl-NL");
  expect(lookupLanguage(["nl"], ["nl-BE", "nl"])).toBe("nl");
});

test("lookupLanguage - matches whole subtags, and skips the wildcard", () => {
  expect(lookupLanguage(["n"], ["nl"])).toBeUndefined();
  expect(lookupLanguage(["*", "nl"], ["en", "nl"])).toBe("nl");
  expect(lookupLanguage(["fr"], ["en", "nl"])).toBeUndefined();
});
