import { expect, it } from "vite-plus/test";

import { McpServerOAuthError } from "./mcpServer.ts";

it("keeps the error type name separate from the MCP server name", () => {
  const error = new McpServerOAuthError({ serverName: "docs-mcp", detail: "Refused." });
  expect(error.name).toBe("McpServerOAuthError");
  expect(error.message).toBe("Could not sign in to docs-mcp: Refused.");
});
