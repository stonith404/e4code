import { ServerSettings } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { expect, it } from "vite-plus/test";

import { SECRET_REDACTED } from "../settingsSecrets.ts";
import { migrateLegacyMcpServerList } from "./legacyMcpServers.ts";

const decodeServerSettings = Schema.decodeUnknownSync(ServerSettings);

it("reads a settings file from before upstream keyed MCP servers by name", () => {
  const migrated = migrateLegacyMcpServerList({
    projectSettingsOverrides: { "project-1": { defaultAutoPull: true } },
    mcpServers: [
      {
        name: "Linear",
        enabled: true,
        providerInstanceIds: ["codex"],
        projectEnabled: { "project-1": false },
        transport: "http",
        url: "https://mcp.linear.app/mcp",
        headers: {},
        oauth: true,
        oauthClientId: "",
        oauthClientSecret: "",
        oauthScopes: "",
        oauthSession: SECRET_REDACTED,
      },
      {
        name: "docs",
        enabled: true,
        providerInstanceIds: [],
        projectEnabled: {},
        transport: "stdio",
        command: "npx",
        args: ["docs-mcp"],
        env: { DOCS_TOKEN: SECRET_REDACTED },
      },
    ],
  });
  const settings = decodeServerSettings(migrated);
  expect(settings.mcpServers).toEqual({
    linear: {
      enabled: true,
      transport: { type: "http", url: "https://mcp.linear.app/mcp", headers: [] },
      oauth: { clientId: "", clientSecret: "", scopes: "", session: SECRET_REDACTED },
    },
    docs: {
      enabled: false,
      transport: {
        type: "stdio",
        command: "npx",
        args: ["docs-mcp"],
        env: [{ name: "DOCS_TOKEN", value: "", sensitive: true, valueRedacted: true }],
      },
    },
  });
  expect(settings.projectSettingsOverrides["project-1" as never]).toMatchObject({
    defaultAutoPull: true,
    mcpServers: { linear: { enabled: false } },
  });
});
