import { describe, expect, it } from "vitest";
import { featureGroup } from "./feature-group";

describe("project feature grouping", () => {
  it("counts empty and unstarted modules as planned", () => {
    expect(featureGroup({ total: 0, done: 0 }, [])).toBe("planned");
    expect(featureGroup({ total: 1, done: 0 }, [{ status: "a_fazer" }])).toBe(
      "planned",
    );
  });

  it("keeps modules under review or partially delivered in progress", () => {
    expect(featureGroup({ total: 1, done: 0 }, [{ status: "revisao" }])).toBe(
      "active",
    );
    expect(
      featureGroup({ total: 2, done: 1 }, [
        { status: "feito" },
        { status: "a_fazer" },
      ]),
    ).toBe("active");
  });

  it("marks modules complete only when all work is done", () => {
    expect(featureGroup({ total: 1, done: 1 }, [{ status: "feito" }])).toBe(
      "done",
    );
  });
});
