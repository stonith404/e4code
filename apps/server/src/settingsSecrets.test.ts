import { DEFAULT_SERVER_SETTINGS, McpServerConfig, McpServerName } from "@t3tools/contracts";
import { assert, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import {
  mapSettingsSecrets,
  mapSettingsSecretValues,
  SECRET_REDACTED,
  withoutRedirectedSecrets,
} from "./settingsSecrets.ts";

const decodeMcpServer = Schema.decodeUnknownSync(McpServerConfig);
const HTTP = McpServerName.make("http");

const httpServer = (url: string, secret: string) =>
  decodeMcpServer({
    transport: { type: "http", url },
    oauth: { clientId: "client", clientSecret: secret, session: secret },
  });

it("maps MCP OAuth secrets through both upstream secret traversals under their pre-upstream slot names", () => {
  const servers = { [HTTP]: httpServer("https://example.com/mcp", "secret") };
  const settings = { ...DEFAULT_SERVER_SETTINGS, mcpServers: servers };
  const slots: Record<string, string> = {};
  const redacted = mapSettingsSecrets(settings, (secret) => {
    slots[secret.secretName] = secret.value;
    return { value: "", redacted: true };
  });
  // Upstream can add other secret groups, so check the MCP slots only
  assert.deepStrictEqual(
    Object.fromEntries(Object.entries(slots).filter(([name]) => name.startsWith("mcp-server-"))),
    {
      "mcp-server-aHR0cA-oauth-client-secret": "secret",
      "mcp-server-aHR0cA-oauth-session": "secret",
    },
  );
  assert.deepStrictEqual(redacted.mcpServers[HTTP]?.oauth, {
    clientId: "client",
    clientSecret: SECRET_REDACTED,
    scopes: "",
    session: SECRET_REDACTED,
  });
  const restored = mapSettingsSecretValues(redacted, (_value, name) => slots[name] ?? "MISSING");
  assert.deepStrictEqual(restored.mcpServers, servers);
});

it("binds kept MCP OAuth credentials to their saved HTTP destination, retaining new credentials", () => {
  const current = {
    ...DEFAULT_SERVER_SETTINGS,
    mcpServers: { [HTTP]: httpServer("https://example.com/mcp", "saved") },
  };
  const inspect = (url: string, secret: string) => {
    const next = { ...current, mcpServers: { [HTTP]: httpServer(url, secret) } };
    const oauth = withoutRedirectedSecrets(current, next).mcpServers[HTTP]?.oauth;
    return [oauth?.clientSecret, oauth?.session];
  };
  assert.deepEqual(inspect("https://other.example/mcp", SECRET_REDACTED), ["", ""]);
  assert.deepEqual(inspect("https://example.com/other", SECRET_REDACTED), ["", ""]);
  assert.deepEqual(inspect("https://EXAMPLE.com/mcp/", SECRET_REDACTED), [
    SECRET_REDACTED,
    SECRET_REDACTED,
  ]);
  assert.deepEqual(inspect("https://other.example/mcp", "new"), ["new", "new"]);
});
