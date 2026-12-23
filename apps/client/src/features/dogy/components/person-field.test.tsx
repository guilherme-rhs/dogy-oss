import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PersonField } from "./person-field";

const api = vi.hoisted(() => ({ people: undefined as unknown }));
vi.mock("../dogy-api", () => ({
  usePeople: () => ({ data: api.people }),
  useItems: () => ({
    data: [
      { spaceId: "loja", assigneeName: "Fernanda (agência)" },
      { spaceId: "loja", assigneeName: " ana souza " },
      { spaceId: "loja", assigneeName: "Ana" },
      { spaceId: "loja", assigneeName: null },
    ],
  }),
}));

const onChange = vi.fn();
function Field({ first }: { first: string }) {
  const [value, setValue] = useState(first);
  return (
    <PersonField
      label="Responsável"
      spaceId="loja"
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}
const show = (first = "") => {
  render(
    <MantineProvider env="test">
      <Field first={first} />
    </MantineProvider>,
  );
  const input = screen.getByLabelText("Responsável", { selector: "input" });
  fireEvent.click(input);
  return input;
};
const names = () => screen.queryAllByRole("option").map((option) => option.textContent);

beforeEach(() => {
  api.people = [
    { spaceId: "loja", name: "Ana Souza" },
    { spaceId: "loja", name: "Bia" },
    { spaceId: "outro", name: "Caio" },
  ];
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
});

it("suggests who has access to the space, then the names from outside", () => {
  show();
  expect(names()).toEqual(["Ana Souza", "Bia", "Ana", "Fernanda (agência)"]);
  expect(screen.getByText("Com acesso ao espaço")).toBeTruthy();
  expect(screen.getByText("De fora do espaço")).toBeTruthy();
});

it("takes a name from outside, and says where it shows", () => {
  const input = show();
  fireEvent.change(input, { target: { value: "Cliente Novo" } });
  expect(onChange).toHaveBeenLastCalledWith("Cliente Novo");
  expect(screen.getByText("De fora: só aparece em “Todas”")).toBeTruthy();
  expect(names()).toEqual([]);
});

it("shows the full list while the field has a name of the list", () => {
  const input = show("Bia");
  expect(names()).toHaveLength(4);
  expect(screen.queryByText(/^De fora:/)).toBeNull();
  fireEvent.change(input, { target: { value: "sou" } });
  expect(names()).toEqual(["Ana Souza"]);
});

it("calls nobody an outsider before the names are here", () => {
  api.people = undefined;
  show("Bia");
  expect(screen.queryByText(/^De fora:/)).toBeNull();
});
