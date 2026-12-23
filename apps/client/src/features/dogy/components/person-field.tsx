import { Autocomplete, AutocompleteProps, OptionsFilter } from "@mantine/core";
import { useAtomValue } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import { useItems, usePeople } from "../dogy-api";
import { nameKey, personChoices } from "../work/people";

/** The whole list while the name is one of it, so another is one click away. */
const filterPeople: OptionsFilter = ({ options, search }) => {
  const groups = options.flatMap((option) => ("group" in option ? [option] : []));
  const typed = nameKey(search);
  const isChosen = groups.some(({ items }) =>
    items.some((item) => "label" in item && nameKey(item.label) === typed),
  );
  return groups
    .map(({ group, items }) => ({
      group,
      items: items.filter(
        (item) => isChosen || ("label" in item && nameKey(item.label).includes(typed)),
      ),
    }))
    .filter(({ items }) => items.length > 0);
};

/** Suggests who has access to the space, and still takes any other name. */
export function PersonField({
  spaceId,
  ...props
}: Omit<AutocompleteProps, "data" | "filter"> & { spaceId: string }) {
  const user = useAtomValue(userAtom);
  const { data: people } = usePeople();
  const { data: items = [] } = useItems(spaceId);
  const { members, outside } = personChoices(people ?? [], items, spaceId, user?.name);
  const typed = nameKey(props.value);
  const isOutside =
    !!people && !!typed && !members.some((name) => nameKey(name) === typed);
  return (
    <Autocomplete
      maxLength={80}
      data={[
        { group: "Com acesso ao espaço", items: members },
        { group: "De fora do espaço", items: outside },
      ].filter((group) => group.items.length > 0)}
      filter={filterPeople}
      description={
        // Without a visible label there is no room for it either.
        props.label && isOutside ? "De fora: só aparece em “Todas”" : undefined
      }
      {...props}
    />
  );
}
