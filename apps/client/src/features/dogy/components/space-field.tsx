import { Select } from "@mantine/core";
import { LAST_SPACE_KEY } from "../space-modules";

export interface SpaceChoice {
  id: string;
  slug: string;
  name: string;
}

/** The space the person used last, or the first one. */
export const lastSpaceOf = (spaces: SpaceChoice[]) => {
  const slug = localStorage.getItem(LAST_SPACE_KEY);
  return spaces.find((space) => space.slug === slug) ?? spaces[0];
};

interface Props {
  spaces: SpaceChoice[];
  value: string;
  onChange: (id: string) => void;
}

/** Picks where something new goes, and remembers it. Hidden with one space. */
export function SpaceField({ spaces, value, onChange }: Props) {
  if (spaces.length < 2) return null;
  return (
    <Select
      label="Espaço"
      allowDeselect={false}
      searchable={spaces.length > 8}
      nothingFoundMessage="Nenhum espaço"
      data={spaces.map(({ id, name }) => ({ value: id, label: name }))}
      value={value}
      onChange={(id) => {
        const space = spaces.find((choice) => choice.id === id);
        if (!space) return;
        localStorage.setItem(LAST_SPACE_KEY, space.slug);
        onChange(space.id);
      }}
    />
  );
}
