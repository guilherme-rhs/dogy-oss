import { expect, it } from "vitest";
import { initialsSource } from "./custom-avatar";

it.each([
  ["Fernanda (agência externa)", "Fernanda"],
  ["Ana  Souza", "Ana Souza"],
  ["João - Loja", "João Loja"],
  ["Rita (Loja) Lima", "Rita Lima"],
  ["(Agência)", "Agência"],
  ["Bia (sem fim", "Bia"],
  ["?", "?"],
])("takes the initials of %s from %s", (name, source) => {
  expect(initialsSource(name)).toBe(source);
});
