// The person in charge is free text: a user of the space, or someone from outside.
import type { SpacePerson, WorkItem } from "../dogy-api";

/** Two names are the same person only when they are equal, never by the first name. */
export const nameKey = (name: string | null | undefined) =>
  name?.trim().toLocaleLowerCase("pt-BR") ?? "";

const unique = (names: string[]) => [
  ...new Map(names.filter(nameKey).map((name) => [nameKey(name), name.trim()])).values(),
];

/** The names to suggest in a space: who has access to it, then who is from outside. */
export function personChoices(
  people: SpacePerson[],
  items: Pick<WorkItem, "spaceId" | "assigneeName">[],
  spaceId: string,
  userName = "",
) {
  const me = nameKey(userName);
  const members = unique(
    people.filter((person) => person.spaceId === spaceId).map(({ name }) => name),
  ).sort((a, b) => Number(nameKey(b) === me) - Number(nameKey(a) === me));
  const known = new Set(members.map(nameKey));
  const outside = unique(
    items
      .filter((item) => item.spaceId === spaceId)
      .map(({ assigneeName }) => assigneeName)
      .filter((name) => !known.has(nameKey(name))),
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));
  return { members, outside };
}
