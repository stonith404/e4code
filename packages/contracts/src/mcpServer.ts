import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString, TrimmedString } from "./baseSchemas.ts";

const emptyByDefault = TrimmedString.pipe(Schema.withDecodingDefault(Effect.succeed("")));
// Same annotation as `secretSetting` in settings.ts, which imports this module through agentTools.ts
const secret = emptyByDefault.annotateKey({ settingsSecret: true });

/** OAuth sign-in for an environment's HTTP server, which providers then reach through E4 Code's proxy. */
export const McpServerOAuthSignIn = Schema.Struct({
  /** A pre-registered client; empty lets E4 Code identify or register itself with the server. */
  clientId: emptyByDefault,
  clientSecret: secret,
  /** Space-separated; empty asks for the scopes the server advertises. */
  scopes: emptyByDefault,
  /** The signed-in tokens, written by the server; clearing it signs out. */
  session: secret,
});
export type McpServerOAuthSignIn = typeof McpServerOAuthSignIn.Type;

/** Where the authorization server sends the browser back, below the environment's HTTP origin. */
export const MCP_SERVER_OAUTH_CALLBACK_PATH = "/oauth/mcp-servers/callback";

export const McpServerOAuthStartInput = Schema.Struct({
  name: TrimmedNonEmptyString,
  /** The callback on the HTTP origin this client reaches the environment at. */
  redirectUri: TrimmedNonEmptyString.check(Schema.isPattern(/^https?:\/\/\S+$/)),
});
export type McpServerOAuthStartInput = typeof McpServerOAuthStartInput.Type;

export const McpServerOAuthStartResult = Schema.Struct({
  authorizationUrl: TrimmedNonEmptyString,
});
export type McpServerOAuthStartResult = typeof McpServerOAuthStartResult.Type;

export class McpServerOAuthError extends Schema.TaggedError<McpServerOAuthError>()(
  "McpServerOAuthError",
  { serverName: Schema.String, detail: Schema.String },
) {
  override get message(): string {
    return `Could not sign in to ${this.serverName}: ${this.detail}`;
  }
}
