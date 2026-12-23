import { expect, it } from "vitest";
import { matchNames, mentionAt, splitMessage } from "./message-text";

const names = ["Ana Lima", "Assistente da Loja", "Bruno Costa", "Bruno Reis"];
const marked = (text: string, kind = "mention") =>
  splitMessage(text, names)
    .filter((part) => part.kind === kind)
    .map((part) => part.text);

it("marks the calls and keeps every character", () => {
  const text = "Oi @ana, veja com @ASSISTENTE DA LOJA e @Bruno Reis.";
  expect(marked(text)).toEqual(["@ana", "@ASSISTENTE DA LOJA", "@Bruno Reis"]);
  expect(
    splitMessage(text, names)
      .map((part) => part.text)
      .join(""),
  ).toBe(text);
});

it("marks no e-mail, no longer word and no first name that two have", () => {
  expect(marked("eu@ana.test @anabela @Bruno")).toEqual([]);
});

it("links only web addresses, without the full stop", () => {
  expect(
    marked("Veja https://dogy.test/a?b=1. E javascript:alert(1)", "link"),
  ).toEqual(["https://dogy.test/a?b=1"]);
});

it("finds the name being typed at the cursor", () => {
  expect(mentionAt("Oi @ass", 7)).toEqual({ at: 3, query: "ass" });
  expect(mentionAt("eu@ass", 6)).toBeNull();
  expect(mentionAt("Oi @a\nb", 7)).toBeNull();
  const all = names.map((name) => ({ name }));
  expect(matchNames(all, "loja").map(({ name }) => name)).toEqual([
    "Assistente da Loja",
  ]);
  expect(matchNames(all, "ana lima oi")).toEqual([]);
});
