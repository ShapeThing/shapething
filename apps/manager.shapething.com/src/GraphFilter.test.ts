import { expect, test } from "vitest";
import { searchedText } from "./GraphFilter.tsx";

test("a type that is being typed is not searched for", () => {
  expect(searchedText("soup type:sha")).toBe("soup");
  expect(searchedText("type:")).toBe("");
  expect(searchedText("Type:data soup")).toBe("soup");
  expect(searchedText("prototype:x")).toBe("prototype:x");
});
