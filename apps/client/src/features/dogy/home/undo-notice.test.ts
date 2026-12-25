import { expect, it } from "vitest";
import { movedMessage } from "./undo-notice";

const item = { title: "Pão", startDate: "2026-12-27" };

it("says the planned start that the move removed", () => {
  expect(movedMessage(item, "nao_planejado")).toBe(
    "“Pão” foi para Não planejado. O início planejado (27/12/2026) foi retirado.",
  );
});

it("says only the column when no date goes away", () => {
  expect(movedMessage(item, "fazendo")).toBe("“Pão” foi para Em andamento.");
  expect(movedMessage({ ...item, startDate: null }, "nao_planejado")).toBe(
    "“Pão” foi para Não planejado.",
  );
});
