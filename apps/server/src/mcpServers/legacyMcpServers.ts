import * as Predicate from "effect/Predicate";

const record = (value: unknown): Readonly<Record<string, unknown>> =>
  Predicate.isObject(value) && !Array.isArray(value) ? value : {};

/**
 * E4 Code saved `mcpServers` as a list before upstream keyed them by name, so a file from then is read in upstream's shape.
 * OAuth fields keep their secret slot markers, whose slot names are unchanged, while env and header secrets were stored under other names and have to be entered again.
 */
export function migrateLegacyMcpServerList(file: unknown): unknown {
  if (!Predicate.isObject(file) || !Array.isArray(file.mcpServers)) return file;
  const servers: Record<string, unknown> = {};
  const projects: Record<string, Record<string, unknown>> = Object.fromEntries(
    Object.entries(record(file.projectSettingsOverrides)).map(([id, entry]) => [id, record(entry)]),
  );
  for (const server of file.mcpServers) {
    if (!Predicate.isObject(server) || typeof server.name !== "string") continue;
    const name = server.name.toLowerCase();
    const variables = (values: unknown) =>
      Object.keys(record(values)).map((variable) => ({
        name: variable,
        value: "",
        sensitive: true,
        valueRedacted: true,
      }));
    // A server no provider was picked for was off everywhere, and every provider gets it now
    const pickedProvider =
      !Array.isArray(server.providerInstanceIds) || server.providerInstanceIds.length > 0;
    servers[name] = {
      enabled: server.enabled !== false && pickedProvider,
      transport:
        server.transport === "stdio"
          ? {
              type: "stdio",
              command: server.command,
              args: server.args ?? [],
              env: variables(server.env),
            }
          : { type: "http", url: server.url, headers: variables(server.headers) },
      ...(server.transport === "http" && server.oauth === true
        ? {
            oauth: {
              clientId: server.oauthClientId ?? "",
              clientSecret: server.oauthClientSecret ?? "",
              scopes: server.oauthScopes ?? "",
              session: server.oauthSession ?? "",
            },
          }
        : {}),
    };
    for (const [id, enabled] of Object.entries(record(server.projectEnabled))) {
      const entry = projects[id] ?? {};
      projects[id] = { ...entry, mcpServers: { ...record(entry.mcpServers), [name]: { enabled } } };
    }
  }
  return { ...file, mcpServers: servers, projectSettingsOverrides: projects };
}
