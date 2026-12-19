import { describe, expect, it } from "vitest";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  cursorConfig,
  isSafeAddress,
} from "./connect-programs";

const ADDRESS = "https://dogy.example/mcp";

describe("connect-programs", () => {
  it.each(["windows", "unix"] as const)(
    "asks for the token in the terminal and sends only its name, on %s",
    (system) => {
      const command = claudeCodeCommand(system, ADDRESS);
      expect(command).toContain(`dogy ${ADDRESS} --header`);
      expect(command).toContain("'Authorization: Bearer ${DOGY_TOKEN}'");
      expect(command).not.toContain("dogy_pat_");
      // One block: a paste must not answer the question with the next line.
      expect(command).toMatch(
        system === "windows"
          ? /^& \{\n[\s\S]*\n\}$/
          : /^sh -c '\n[^']*\n' && claude [^\n]*$/,
      );
    },
  );

  it("writes files that the programs can read", () => {
    expect(JSON.parse(cursorConfig(ADDRESS, "t")).mcpServers.dogy).toEqual({
      url: ADDRESS,
      headers: { Authorization: "Bearer t" },
    });
    expect(
      JSON.parse(claudeDesktopConfig("windows", ADDRESS, "t")).mcpServers.dogy
        .env,
    ).toEqual({ DOGY_URL: ADDRESS, DOGY_TOKEN: "t" });
  });

  it("only trusts plain http on this computer", () => {
    expect(isSafeAddress("http://localhost:3000/mcp")).toBe(true);
    expect(isSafeAddress(ADDRESS)).toBe(true);
    expect(isSafeAddress("http://192.168.0.9:3000/mcp")).toBe(false);
  });
});
