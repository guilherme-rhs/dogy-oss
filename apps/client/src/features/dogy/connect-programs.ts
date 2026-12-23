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

/** For ~/.codex/config.toml. */
export const codexConfig = (address: string, token: string) =>
  [
    "[mcp_servers.dogy]",
    `url = "${address}"`,
    `http_headers = { Authorization = "Bearer ${token}" }`,
  ].join("\n");

// With sign-in through the browser there is no token to copy: only the address.

export const signInCommands = {
  "claude-code": (address: string) =>
    `claude mcp add --transport http --scope user dogy ${address}`,
  codex: (address: string) => `codex mcp add dogy --url ${address}`,
  cursor: (address: string) => servers({ url: address }),
  outro: (address: string) => address,
};

/**
 * The optional plugin of Claude Code: it wakes the agent when someone calls it.
 * The key is not here, or the terminal history would keep it.
 */
export const wakeCommands = (address: string) =>
  [
    "claude plugin marketplace add guilherme-rhs/dogy-oss --sparse .claude-plugin integrations",
    `claude plugin install dogy@dogy --config endereco=${address.replace(/\/mcp$/, "")}`,
  ].join("\n");

/** Typed inside Claude Code: it asks for the key and does not show it. */
export const WAKE_KEY_COMMAND = "/plugin configure dogy@dogy";

/** Opens Cursor with the question to add this server. */
export const cursorLink = (address: string) =>
  `cursor://anysphere.cursor-deeplink/mcp/install?name=dogy&config=${encodeURIComponent(
    btoa(JSON.stringify({ url: address })),
  )}`;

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
