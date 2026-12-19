#!/usr/bin/env node
/**
 * Connects an AI program that only starts local commands (stdio) to the MCP
 * address of the Dogy. The token comes from the DOGY_TOKEN variable, never
 * from the command line, where other programs could read it.
 *
 * The build also serves it to download, at /dogy-mcp.mjs.
 *
 * DOGY_URL=http://localhost:3000/mcp DOGY_TOKEN=<SEU_TOKEN> node mcp-stdio.mjs
 */
import { createInterface } from "node:readline";

const token = process.env.DOGY_TOKEN;
const url = process.env.DOGY_URL ?? "http://localhost:3000/mcp";
if (!token) {
  console.error("Falta a variável DOGY_TOKEN.");
  process.exit(1);
}

// Without HTTPS, anyone on the way could read the token.
const { protocol, hostname } = URL.canParse(url) ? new URL(url) : {};
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
if (protocol !== "https:" && !(protocol === "http:" && isLocal)) {
  console.error("DOGY_URL precisa começar com https:// fora deste computador.");
  process.exit(1);
}

let protocolVersion;

async function forward(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method } = message;
  const reply = (body) => {
    if (id !== undefined) console.log(JSON.stringify(body));
  };
  const fail = (text) =>
    reply({ jsonrpc: "2.0", id, error: { code: -32000, message: text } });

  try {
    const response = await fetch(url, {
      method: "POST",
      // Another address must not receive the token.
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
        ...(protocolVersion && { "MCP-Protocol-Version": protocolVersion }),
      },
      body: line,
    });
    // The answer is one message, as plain JSON or inside an event stream.
    const answer = await response.text();
    const text = answer.match(/^data: ?(\{.*)$/m)?.[1] ?? answer;
    const body = text ? JSON.parse(text) : undefined;
    if (!response.ok) {
      return fail(body?.error?.message ?? `Dogy respondeu ${response.status}.`);
    }
    if (method === "initialize") {
      protocolVersion = body?.result?.protocolVersion;
    }
    if (body) reply(body);
  } catch {
    fail("Não consegui falar com o Dogy. Ele está ligado?");
  }
}

// One at a time, so that the first message settles the protocol version.
for await (const line of createInterface({ input: process.stdin })) {
  if (line.trim()) await forward(line);
}
