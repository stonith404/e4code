import { m, type MessageResolver } from "~/i18n/messages";
import { msg } from "gt-react";
import {
  MCP_SERVER_OAUTH_CALLBACK_PATH,
  McpServerConfig,
  McpServerName,
  type McpServerVariable,
  type ProjectId,
  type ProjectSettingsOverrides,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const decodeMcpServerConfig = Schema.decodeUnknownOption(McpServerConfig);
const decodeMcpServerName = Schema.decodeUnknownOption(McpServerName);

/** A saved secret arrives as its redaction marker, and sending the marker back keeps it. */
export interface SecretDraft {
  readonly value: string;
  readonly saved: boolean;
}

export interface VariableDraft extends SecretDraft {
  /** Keeps a row's identity while its key is edited. */
  readonly id: string;
  readonly key: string;
  /** Typed values are secrets; a plain one, such as a `${VAR}` reference written into settings.json, stays plain. */
  readonly sensitive: boolean;
}

export interface McpServerDraft {
  readonly name: string;
  readonly transport: McpServerConfig["transport"]["type"];
  readonly enabled: boolean;
  readonly command: string;
  /** One argument per line, so an argument may contain spaces. */
  readonly args: string;
  readonly env: ReadonlyArray<VariableDraft>;
  readonly url: string;
  readonly headers: ReadonlyArray<VariableDraft>;
  readonly oauth: boolean;
  /** Empty lets E4 Code identify or register itself with the server. */
  readonly clientId: string;
  readonly clientSecret: SecretDraft;
  readonly scopes: string;
}

const variableDrafts = (variables: ReadonlyArray<McpServerVariable>) =>
  variables.map((variable) => ({
    id: variable.name,
    key: variable.name,
    value: variable.value,
    saved: variable.valueRedacted === true,
    sensitive: variable.sensitive,
  }));

export function draftFromServer(name: string, server: McpServerConfig | null): McpServerDraft {
  const draft: McpServerDraft = {
    name,
    transport: "http",
    enabled: true,
    command: "",
    args: "",
    env: [],
    url: "",
    headers: [],
    oauth: false,
    clientId: "",
    clientSecret: { value: "", saved: false },
    scopes: "",
  };
  if (server === null) return draft;
  const { transport, oauth } = server;
  if (transport.type === "stdio") {
    return {
      ...draft,
      transport: "stdio",
      enabled: server.enabled,
      command: transport.command,
      args: transport.args.join("\n"),
      env: variableDrafts(transport.env),
    };
  }
  return {
    ...draft,
    enabled: server.enabled,
    url: transport.url,
    headers: variableDrafts(transport.headers),
    oauth: oauth !== undefined,
    clientId: oauth?.clientId ?? "",
    clientSecret: { value: oauth?.clientSecret ?? "", saved: (oauth?.clientSecret ?? "") !== "" },
    scopes: oauth?.scopes ?? "",
  };
}

/** Saved secrets stay on the environment that saved them, so another one drops them from the draft. */
export function draftForEnvironment(
  draft: McpServerDraft,
  previous: McpServerConfig | null,
): McpServerDraft {
  const own = draftFromServer(draft.name, previous);
  const held = (entries: ReadonlyArray<VariableDraft>, saved: ReadonlyArray<VariableDraft>) =>
    entries.filter(
      (entry) => !entry.saved || saved.some((other) => other.saved && other.key === entry.key),
    );
  return {
    ...draft,
    env: held(draft.env, own.env),
    headers: held(draft.headers, own.headers),
    clientSecret:
      draft.clientSecret.saved && !own.clientSecret.saved
        ? { value: "", saved: false }
        : draft.clientSecret,
  };
}

export interface McpServerDraftProblem {
  readonly field: "name" | "command" | "url";
  readonly message: string;
}

const variablesFromDrafts = (entries: ReadonlyArray<VariableDraft>): McpServerVariable[] =>
  entries.flatMap((entry) => {
    const name = entry.key.trim();
    if (name === "") return [];
    if (entry.saved) return [{ name, value: "", sensitive: true, valueRedacted: true }];
    return entry.value === "" ? [] : [{ name, value: entry.value, sensitive: entry.sensitive }];
  });

/**
 * The server to save, or why the draft cannot be saved. A change to how the server signs in
 * clears its session, since tokens from the old client or URL no longer apply.
 */
export function serverFromDraft(
  draft: McpServerDraft,
  previous: McpServerConfig | null,
  takenNames: ReadonlySet<string>,
  resolve: MessageResolver = m,
):
  | { readonly name: McpServerName; readonly server: McpServerConfig }
  | { readonly problem: McpServerDraftProblem } {
  const name = draft.name.trim();
  if (name === "") return { problem: { field: "name", message: resolve(msg("Enter a name.")) } };
  const decodedName = decodeMcpServerName(name);
  if (Option.isNone(decodedName)) {
    return {
      problem: {
        field: "name",
        message: resolve(
          msg(
            "Start with a lowercase letter and use only lowercase letters, digits, dashes, and underscores (not t3-code or t3-code-direct).",
          ),
        ),
      },
    };
  }
  if (previous === null && takenNames.has(name)) {
    return {
      problem: {
        field: "name",
        message: resolve(msg`A server named ${{ name }} already exists.`),
      },
    };
  }
  if (draft.transport === "stdio" && draft.command.trim() === "") {
    return {
      problem: {
        field: "command",
        message: resolve(msg("Enter the command that starts the server.")),
      },
    };
  }
  const url = draft.url.trim();
  if (draft.transport === "http" && !/^https?:\/\/\S+$/.test(url)) {
    return {
      problem: { field: "url", message: resolve(msg("Enter the server's http or https URL.")) },
    };
  }
  const clientId = draft.clientId.trim();
  const clientSecret = clientId === "" ? "" : draft.clientSecret.value;
  const scopes = draft.scopes.trim();
  const before = previous?.oauth;
  const kept =
    before !== undefined &&
    previous?.transport.type === "http" &&
    previous.transport.url === url &&
    before.clientId === clientId &&
    before.scopes === scopes &&
    before.clientSecret === clientSecret;
  const candidate = {
    enabled: draft.enabled,
    transport:
      draft.transport === "stdio"
        ? {
            type: "stdio",
            command: draft.command.trim(),
            args: draft.args.split("\n").filter((arg) => arg.trim() !== ""),
            env: variablesFromDrafts(draft.env),
          }
        : {
            type: "http",
            url,
            headers: variablesFromDrafts(draft.headers),
            // The page does not edit upstream's registered client, so an edit keeps it
            ...(previous?.transport.type === "http" && previous.transport.oauth !== undefined
              ? { oauth: previous.transport.oauth }
              : {}),
          },
    ...(draft.transport === "http" && draft.oauth
      ? {
          oauth: {
            clientId,
            clientSecret,
            scopes,
            session: kept ? before.session : "",
          },
        }
      : {}),
  };
  return Option.match(decodeMcpServerConfig(candidate), {
    onSome: (server) => ({ name: decodedName.value, server }),
    onNone: () => ({
      problem: { field: "name", message: resolve(msg("The server could not be saved.")) },
    }),
  });
}

/** Whether `name` is on in every one of `projectIds`, or environment-wide without any. */
export function serverEnabledIn(
  name: McpServerName,
  server: McpServerConfig,
  overrides: Readonly<Record<string, ProjectSettingsOverrides>>,
  projectIds: ReadonlyArray<ProjectId>,
) {
  return projectIds.length === 0
    ? server.enabled
    : projectIds.every((id) => overrides[id]?.mcpServers?.[name]?.enabled ?? server.enabled);
}

/**
 * A project's overrides with `name` switched on or off, or with null following the environment again.
 * A server the project defines itself keeps its transport, and null removes it.
 */
export function withProjectSwitch(
  entry: ProjectSettingsOverrides,
  name: McpServerName,
  enabled: boolean | null,
): ProjectSettingsOverrides | null {
  const { [name]: current, ...others } = entry.mcpServers ?? {};
  const mcpServers = enabled === null ? others : { ...others, [name]: { ...current, enabled } };
  const { mcpServers: _replaced, ...rest } = entry;
  const next = Object.keys(mcpServers).length === 0 ? rest : { ...rest, mcpServers };
  return Object.keys(next).length === 0 ? null : next;
}

/** The callback the authorization server must allow, on the origin this client reaches. */
export function mcpServerRedirectUri(httpBaseUrl: string): string {
  return new URL(MCP_SERVER_OAUTH_CALLBACK_PATH, httpBaseUrl).href;
}
