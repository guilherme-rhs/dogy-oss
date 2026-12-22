import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import { PageColorPicker } from "./page-color-picker";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeAll(() => {
  window.matchMedia ??= (media) => ({
    media,
    matches: false,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  });
});

it("waits for a valid hex color and applies it only on confirmation", () => {
  const onChange = vi.fn();
  render(
    <MantineProvider env="test">
      <PageColorPicker value="#112233" onChange={onChange} />
    </MantineProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Custom page color" }));
  const field = screen.getByRole("textbox", { name: "Hex color" });
  const apply = screen.getByRole("button", { name: "Apply color" });
  expect(field).toHaveProperty("value", "#112233");

  fireEvent.change(field, { target: { value: "#bad" } });
  expect(apply).toHaveProperty("disabled", true);
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onChange).not.toHaveBeenCalled();

  fireEvent.change(field, { target: { value: "#21ab90" } });
  expect(apply).toHaveProperty("disabled", false);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange).toHaveBeenCalledWith("#21AB90");
});
