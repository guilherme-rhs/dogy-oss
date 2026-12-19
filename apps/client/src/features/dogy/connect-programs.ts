export type System = "windows" | "unix";

/** Shown on the screen in place of the token. */
export const TOKEN_PLACEHOLDER = "<SEU_TOKEN>";

/**
 * The token is typed, hidden, into the terminal: neither the command history
 * nor the Claude Code settings keep it. A paste of many lines runs as one command, so
 * the next line does not land in the question.
 */
export function claudeCodeCommand(system: System, address: string) {
  const add = `claude mcp add --transport http --scope user dogy ${address} --header 'Authorization: Bearer \${DOGY_TOKEN}'`;
  if (system === "windows") {
    return [
      "& {",
      '  $t = Read-Host "Token" -AsSecureString',
      '  [Environment]::SetEnvironmentVariable("DOGY_TOKEN", [Net.NetworkCredential]::new("", $t).Password, "User")',
      `  ${add}`,
      "}",
    ].join("\n");
  }
  // bash, zsh and fish read it the same way. A second run repeats no line.
  return [
    "sh -c '",
    '  printf "Token: "; stty -echo; read -r DOGY_TOKEN; stty echo; echo',
    '  (umask 077; printf "export DOGY_TOKEN=%s\\n" "$DOGY_TOKEN" > ~/.dogy-token)',
    '  case "$SHELL" in',
    "    */fish) mkdir -p ~/.config/fish/conf.d; rc=~/.config/fish/conf.d/dogy.fish ;;",
    '    *) rc=~/."${SHELL##*/}"rc ;;',
    "  esac",
    '  grep -qs dogy-token "$rc" || echo "[ -f ~/.dogy-token ] && source ~/.dogy-token" >> "$rc"',
    `' && ${add}`,
  ].join("\n");
}

const servers = (dogy: object) =>
  JSON.stringify({ mcpServers: { dogy } }, null, 2);

export const cursorConfig = (address: string, token: string) =>
  servers({ url: address, headers: { Authorization: `Bearer ${token}` } });

export const claudeDesktopConfig = (
  system: System,
  address: string,
  token: string,
) =>
  servers({
    command: "node",
    args: [
      system === "windows"
        ? "C:\\Users\\SEU_USUARIO\\dogy-mcp.mjs"
        : "/CAMINHO/DA/SUA/PASTA/dogy-mcp.mjs",
    ],
    env: { DOGY_URL: address, DOGY_TOKEN: token },
  });

/** The connector of Claude Desktop refuses to send a token without HTTPS. */
export const isSafeAddress = (address: string) => {
  const { protocol, hostname } = new URL(address);
  return (
    protocol === "https:" ||
    ["localhost", "127.0.0.1", "[::1]"].includes(hostname)
  );
};
