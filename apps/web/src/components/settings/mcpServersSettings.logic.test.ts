import {
  type McpServerConfig,
  McpServerName,
  ProjectId,
  type ProjectSettingsOverrides,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  draftForEnvironment,
  draftFromServer,
  serverEnabledIn,
  serverFromDraft,
  withProjectSwitch,
} from "./mcpServersSettings.logic";

const MARKER = "••••••";
const LINEAR = McpServerName.make("linear");
const PROJECT = ProjectId.make("project-1");
const OTHER_PROJECT = ProjectId.make("project-2");

const saved: McpServerConfig = {
  enabled: true,
  transport: {
    type: "http",
    url: "https://mcp.example.com/mcp",
    headers: [{ name: "X-Api-Key", value: "", sensitive: true, valueRedacted: true }],
  },
  oauth: { clientId: "client", clientSecret: MARKER, scopes: "", session: MARKER },
};

describe("serverFromDraft", () => {
  it.each(["t3-code", "t3-code-direct", "Linear"])("rejects the server name %s", (name) => {
    const draft = draftFromServer(name, saved);
    expect(serverFromDraft(draft, null, new Set())).toMatchObject({ problem: { field: "name" } });
  });

  it("keeps saved secrets and the sign-in until how the server signs in changes", () => {
    const draft = draftFromServer("linear", saved);
    expect(serverFromDraft({ ...draft, enabled: false }, saved, new Set(["linear"]))).toEqual({
      name: LINEAR,
      server: { ...saved, enabled: false },
    });

    for (const change of [
      { url: "https://mcp.example.com/v2/mcp" },
      { clientId: "other-client" },
      { clientSecret: { value: "new-secret", saved: false } },
      { clientId: "" },
    ]) {
      const result = serverFromDraft({ ...draft, ...change }, saved, new Set(["linear"]));
      expect("server" in result && result.server.oauth, JSON.stringify(change)).toMatchObject({
        session: "",
      });
    }
    const off = serverFromDraft({ ...draft, oauth: false }, saved, new Set(["linear"]));
    expect("server" in off && off.server.oauth).toBeUndefined();
  });

  it("keeps upstream's registered OAuth client on the transport", () => {
    const registered: McpServerConfig = {
      enabled: true,
      transport: {
        ...saved.transport,
        type: "http",
        url: "https://mcp.example.com/mcp",
        headers: [],
        oauth: { clientId: "registered", clientSecret: { value: "", sensitive: true } },
      },
    };
    const draft = draftFromServer("linear", registered);
    const result = serverFromDraft({ ...draft, enabled: false }, registered, new Set(["linear"]));
    expect("server" in result && result.server.transport).toMatchObject({
      oauth: { clientId: "registered" },
    });
  });

  it("stores typed values as secrets and keeps a plain value plain", () => {
    const draft = {
      ...draftFromServer("docs", null),
      transport: "stdio" as const,
      command: "npx",
      env: [
        { id: "a", key: "TOKEN", value: "typed", saved: false, sensitive: true },
        { id: "b", key: "TEAM", value: "${TEAM}", saved: false, sensitive: false },
        { id: "c", key: "EMPTY", value: "", saved: false, sensitive: true },
      ],
    };
    const result = serverFromDraft(draft, null, new Set());
    expect("server" in result && result.server.transport).toMatchObject({
      env: [
        { name: "TOKEN", value: "typed", sensitive: true },
        { name: "TEAM", value: "${TEAM}", sensitive: false },
      ],
    });
  });
});

describe("draftForEnvironment", () => {
  it("drops saved secrets the environment never saved and keeps typed ones", () => {
    const draft = {
      ...draftFromServer("linear", saved),
      headers: [
        { id: "saved", key: "X-Api-Key", value: "", saved: true, sensitive: true },
        { id: "typed", key: "X-Team", value: "core", saved: false, sensitive: true },
      ],
    };
    expect(draftForEnvironment(draft, null)).toMatchObject({
      headers: [{ key: "X-Team", value: "core" }],
      clientSecret: { value: "", saved: false },
    });
    expect(draftForEnvironment(draft, saved)).toEqual(draft);
  });
});

describe("withProjectSwitch", () => {
  it("switches an environment server in a project until reset", () => {
    const overrides: Record<string, ProjectSettingsOverrides> = {
      [OTHER_PROJECT]: withProjectSwitch({ defaultAutoPull: true }, LINEAR, false)!,
    };
    expect(serverEnabledIn(LINEAR, saved, overrides, [])).toBe(true);
    expect(serverEnabledIn(LINEAR, saved, overrides, [OTHER_PROJECT])).toBe(false);
    expect(serverEnabledIn(LINEAR, saved, overrides, [PROJECT, OTHER_PROJECT])).toBe(false);
    expect(withProjectSwitch(overrides[OTHER_PROJECT]!, LINEAR, null)).toEqual({
      defaultAutoPull: true,
    });
    expect(withProjectSwitch({ mcpServers: { [LINEAR]: { enabled: false } } }, LINEAR, null)).toBe(
      null,
    );
  });

  it("keeps the transport of a server the project defines itself", () => {
    const transport = { type: "stdio" as const, command: "tracker-mcp", args: [], env: [] };
    expect(
      withProjectSwitch({ mcpServers: { [LINEAR]: { enabled: true, transport } } }, LINEAR, false),
    ).toEqual({ mcpServers: { [LINEAR]: { enabled: false, transport } } });
  });
});
