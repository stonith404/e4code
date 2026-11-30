import { T, useGT, useMessages } from "gt-react";
import {
  AuthProvidersManageScope,
  type EnvironmentId,
  type McpServerConfig,
  type McpServerName,
  type McpServers as McpServerRecord,
  mcpServerTransportSummary,
  type ProjectId,
  type ProjectSettingsOverrides,
  type ServerSettingsPatch,
} from "@t3tools/contracts";
import * as Cause from "effect/Cause";
import { CopyIcon, EllipsisIcon, PlugIcon, PlusIcon, XIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { randomUUID } from "~/lib/utils";
import { readLocalApi } from "~/localApi";
import { environmentIdsKey } from "../../state/environmentAtomList";
import type { EnvironmentPresentation } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { readPreparedConnection, useEnvironmentsWithScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { toastManager } from "../ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  draftForEnvironment,
  draftFromServer,
  type McpServerDraft,
  type McpServerDraftProblem,
  mcpServerRedirectUri,
  serverEnabledIn,
  serverFromDraft,
  type VariableDraft,
  withProjectSwitch,
} from "./mcpServersSettings.logic";
import { SecretInput } from "./SecretInput";
import { useSettingsScope } from "./SettingsScopeContext";
import { settingsScopeEnvironmentLabel } from "./settingsScopeAxis";
import { useSearchableSetting } from "./settingsSearch";
import { SettingResetButton, SettingsPageContainer, SettingsSection } from "./settingsLayout";

const failureMessage = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause);
  return error instanceof Error ? error.message : String(error);
};

export function McpServersSettingsPanel() {
  const setting = useSearchableSetting();
  const gt = useGT();
  const { scope, environment, connectedEnvironments } = useSettingsScope();
  const members = connectedEnvironments.filter(
    (candidate) => candidate.serverConfig?.mcpServerSettings === true,
  );
  if (members.length > 0) {
    return (
      <SettingsPageContainer>
        <McpServers
          key={environmentIdsKey(members.map((member) => member.environmentId))}
          members={members}
          projects={scope.kind === "project" || scope.kind === "checkout" ? scope.members : []}
        />
      </SettingsPageContainer>
    );
  }
  return (
    <SettingsPageContainer>
      <SettingsSection {...setting("mcp-servers")}>
        <McpServersEmpty
          title={gt("MCP servers unavailable")}
          description={
            environment !== null
              ? gt("Update {value0} to manage its MCP servers.", { value0: environment.label })
              : gt("Connect an environment to manage the MCP servers its agents use.")
          }
        />
      </SettingsSection>
    </SettingsPageContainer>
  );
}

function McpServersEmpty(props: { readonly title: string; readonly description: string }) {
  return (
    <Empty className="min-h-52">
      <EmptyMedia variant="icon">
        <PlugIcon />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>{props.title}</EmptyTitle>
        <EmptyDescription>{props.description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

interface Holding {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  /** The selected project's IDs in this environment; empty outside a project scope. */
  readonly projectIds: ReadonlyArray<ProjectId>;
  readonly servers: McpServerRecord;
  readonly overrides: Readonly<Record<string, ProjectSettingsOverrides>>;
}

interface HeldServer extends Holding {
  readonly server: McpServerConfig;
  /** Defined in the selected project's overrides, such as by an agent, rather than for the environment. */
  readonly ownedByProject: boolean;
}

/** The environment's servers, with those the selected project defines itself in place of any of the same name. */
function heldServers(holding: Holding): ReadonlyMap<string, HeldServer> {
  const held = new Map<string, HeldServer>(
    Object.entries(holding.servers).map(([name, server]) => [
      name,
      { ...holding, server, ownedByProject: false },
    ]),
  );
  for (const id of holding.projectIds) {
    for (const [name, entry] of Object.entries(holding.overrides[id]?.mcpServers ?? {})) {
      if (entry.transport === undefined || held.get(name)?.ownedByProject) continue;
      const server = { enabled: entry.enabled, transport: entry.transport };
      held.set(name, { ...holding, server, ownedByProject: true });
    }
  }
  return held;
}

/** Each of the holding's projects with `name` switched, or with null following the environment again. */
const projectSwitchPatch = (
  holding: Holding,
  name: McpServerName,
  enabled: boolean | null,
): ServerSettingsPatch => ({
  projectSettingsOverrides: Object.fromEntries(
    holding.projectIds.map((id) => [
      id,
      withProjectSwitch(holding.overrides[id] ?? {}, name, enabled),
    ]),
  ),
});

/** One row per server name; with several environments selected, every change reaches each of them. */
function McpServers({
  members,
  projects,
}: {
  readonly members: ReadonlyArray<EnvironmentPresentation>;
  readonly projects: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly id: ProjectId;
  }>;
}) {
  const setting = useSearchableSetting();
  const gt = useGT();
  const messages = useMessages();
  // A stdio server is a command the host runs, so it takes the provider settings grant.
  const writable = useEnvironmentsWithScope(members, AuthProvidersManageScope);
  const readOnly = members.some((member) => !writable.has(member.environmentId));
  const projectScoped = projects.length > 0;
  const multiple = members.length > 1;
  const holdings: ReadonlyArray<Holding> = members.map((member) => ({
    environmentId: member.environmentId,
    label: settingsScopeEnvironmentLabel(member, members),
    projectIds: projects
      .filter((project) => project.environmentId === member.environmentId)
      .map((project) => project.id),
    servers: member.serverConfig?.settings.mcpServers ?? {},
    overrides: member.serverConfig?.settings.projectSettingsOverrides ?? {},
  }));
  const rows = new Map<string, HeldServer[]>();
  for (const holding of holdings) {
    for (const [name, held] of heldServers(holding)) {
      rows.set(name, [...(rows.get(name) ?? []), held]);
    }
  }
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, {
    reportFailure: false,
  });
  const [editing, setEditing] = useState<
    | null
    | {
        readonly name: McpServerName;
        readonly server: McpServerConfig;
      }
    | { readonly name: null; readonly server: null }
  >(null);
  const [removing, setRemoving] = useState<McpServerName | null>(null);
  const [busy, setBusy] = useState(false);

  /** `next` returns an environment's settings patch, or null to leave it alone. */
  const save = async (next: (holding: Holding) => ServerSettingsPatch | null) => {
    const writes = holdings.flatMap((holding) => {
      const patch = next(holding);
      return patch === null ? [] : [{ holding, patch }];
    });
    setBusy(true);
    const results = await Promise.all(
      writes.map(({ holding, patch }) =>
        updateSettings({ environmentId: holding.environmentId, input: { patch } }),
      ),
    );
    setBusy(false);
    const failed = writes.flatMap(({ holding }, index) => {
      const result = results[index];
      return result && result._tag !== "Success"
        ? [`${holding.label}: ${failureMessage(result.cause)}`]
        : [];
    });
    if (failed.length === 0) return true;
    toastManager.add({
      type: "error",
      title: gt("MCP server not saved"),
      description: failed.join("\n"),
    });
    return false;
  };
  /** Applies `apply` to each environment where `name` is a row. */
  const change = (name: McpServerName, apply: (held: HeldServer) => ServerSettingsPatch | null) =>
    save((holding) => {
      const held = heldServers(holding).get(name);
      return held === undefined ? null : apply(held);
    });
  const upsert = (draft: McpServerDraft, missingOnly = false) =>
    save((holding) => {
      const previous = Object.hasOwn(holding.servers, draft.name.trim())
        ? holding.servers[draft.name.trim() as McpServerName]!
        : null;
      if (previous !== null && missingOnly) return null;
      const plan = serverFromDraft(
        draftForEnvironment(draft, previous),
        previous,
        new Set(Object.keys(holding.servers)),
        messages,
      );
      if (!("server" in plan)) return null;
      // A server added from a project's settings is on only in that project.
      if (previous === null && !missingOnly && holding.projectIds.length > 0) {
        return {
          mcpServers: { [plan.name]: { ...plan.server, enabled: false } },
          ...projectSwitchPatch(holding, plan.name, true),
        };
      }
      return { mcpServers: { [plan.name]: plan.server } };
    });

  return (
    <>
      <SettingsSection
        {...setting("mcp-servers")}
        headerAction={
          readOnly ? null : (
            <Button
              size="xs"
              variant="ghost-muted"
              disabled={busy}
              onClick={() => setEditing({ name: null, server: null })}
            >
              <PlusIcon className="size-3" />
              <span>
                <T>Add server</T>
              </span>
            </Button>
          )
        }
      >
        {projectScoped ? (
          <p className="px-4 pt-3 text-xs text-muted-foreground">
            <T>
              Servers are shared across the environment. The switch turns one on or off in this
              project.
            </T>
          </p>
        ) : null}
        {rows.size === 0 ? (
          <McpServersEmpty
            title={gt("No MCP servers")}
            description={
              readOnly
                ? gt("Agents here get no extra MCP servers.")
                : gt("Click “Add server” to give agents the tools of another MCP server.")
            }
          />
        ) : (
          [...rows.entries()].map(([key, holders]) => {
            const name = key as McpServerName;
            return (
              <McpServerRow
                key={name}
                name={name}
                holders={holders}
                missing={holdings
                  .filter(
                    (holding) =>
                      !holders.some((holder) => holder.environmentId === holding.environmentId),
                  )
                  .map((holding) => holding.label)}
                multiple={multiple}
                readOnly={readOnly}
                busy={busy}
                onToggle={(enabled) =>
                  void change(name, (held) =>
                    held.projectIds.length === 0
                      ? { mcpServers: { [name]: { ...held.server, enabled } } }
                      : projectSwitchPatch(held, name, enabled),
                  )
                }
                onResetProject={() =>
                  void change(name, (held) =>
                    held.ownedByProject ? null : projectSwitchPatch(held, name, null),
                  )
                }
                onSignOut={() =>
                  void change(name, ({ server, ownedByProject }) =>
                    server.oauth === undefined || ownedByProject
                      ? null
                      : {
                          mcpServers: {
                            [name]: { ...server, oauth: { ...server.oauth, session: "" } },
                          },
                        },
                  )
                }
                onAddEverywhere={(server) => void upsert(draftFromServer(name, server), true)}
                onEdit={(server) => setEditing({ name, server })}
                onRemove={() => setRemoving(name)}
              />
            );
          })
        )}
      </SettingsSection>
      {editing !== null && !readOnly ? (
        <McpServerDialog
          environments={holdings}
          name={editing.name}
          server={editing.server}
          takenNames={new Set(rows.keys())}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (draft) => {
            if (await upsert(draft)) setEditing(null);
          }}
        />
      ) : null}
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{gt("Remove {name}?", { name: removing ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>
              <T>
                New agent sessions stop getting its tools, and its saved secrets and sign-in are
                deleted.
              </T>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              <T>Cancel</T>
            </AlertDialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                const name = removing;
                setRemoving(null);
                if (name !== null) {
                  void change(name, (held) =>
                    held.ownedByProject
                      ? projectSwitchPatch(held, name, null)
                      : { mcpServers: { [name]: null } },
                  );
                }
              }}
            >
              <T>Remove server</T>
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}

const signsIn = (holder: HeldServer) => !holder.ownedByProject && holder.server.oauth !== undefined;
const signedIn = (holder: HeldServer) => signsIn(holder) && holder.server.oauth?.session !== "";

function McpServerRow(props: {
  readonly name: McpServerName;
  readonly holders: ReadonlyArray<HeldServer>;
  readonly missing: ReadonlyArray<string>;
  readonly multiple: boolean;
  readonly readOnly: boolean;
  readonly busy: boolean;
  readonly onToggle: (enabled: boolean) => void;
  readonly onResetProject: () => void;
  readonly onSignOut: () => void;
  readonly onAddEverywhere: (server: McpServerConfig) => void;
  readonly onEdit: (server: McpServerConfig) => void;
  readonly onRemove: () => void;
}) {
  const gt = useGT();
  const [first] = props.holders;
  if (first === undefined) return null;
  const { server, ownedByProject } = first;
  const unsigned = props.holders.filter((holder) => signsIn(holder) && !signedIn(holder));
  const enabled = props.holders.every((holder) =>
    holder.ownedByProject
      ? holder.server.enabled
      : serverEnabledIn(props.name, holder.server, holder.overrides, holder.projectIds),
  );
  const projectOverridden = props.holders.some(
    (holder) =>
      !holder.ownedByProject &&
      holder.projectIds.some(
        (id) => holder.overrides[id]?.mcpServers?.[props.name]?.enabled !== undefined,
      ),
  );
  return (
    <div className="flex items-center gap-3 border-t border-border/60 px-3 py-3 first:border-t-0 sm:px-4">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate text-sm font-medium">{props.name}</p>
          {ownedByProject ? (
            <Badge variant="secondary" size="sm">
              <T>This project</T>
            </Badge>
          ) : null}
          {unsigned.length > 0 ? (
            <Badge variant="secondary" size="sm">
              {props.multiple
                ? gt("Not signed in on {value0}", {
                    value0: unsigned.map((holder) => holder.label).join(", "),
                  })
                : gt("Not signed in")}
            </Badge>
          ) : null}
          {props.missing.length > 0 ? (
            <Badge variant="secondary" size="sm">
              {gt("Not on {environments}", { environments: props.missing.join(", ") })}
            </Badge>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {mcpServerTransportSummary(server.transport)}
        </p>
      </div>
      {props.readOnly ? null : (
        <div className="flex shrink-0 items-center gap-3">
          {unsigned.length > 0 ? (
            <SignInButton
              targets={unsigned}
              multiple={props.multiple}
              name={props.name}
              disabled={props.busy}
            />
          ) : null}
          <div className="flex items-center gap-1">
            {projectOverridden ? (
              <SettingResetButton
                ariaLabel={gt("{value0} in this project", { value0: props.name })}
                tooltip={gt("Use the environment setting")}
                disabled={props.busy}
                onClick={props.onResetProject}
              />
            ) : null}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Switch
                    size="sm"
                    aria-label={
                      enabled
                        ? gt("Switch off {name}", { name: props.name })
                        : gt("Switch on {name}", { name: props.name })
                    }
                    checked={enabled}
                    disabled={props.busy}
                    onCheckedChange={(checked) => props.onToggle(checked)}
                  />
                }
              />
              <TooltipPopup side="top">{enabled ? gt("Switch off") : gt("Switch on")}</TooltipPopup>
            </Tooltip>
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost-muted"
                    disabled={props.busy}
                    aria-label={gt("More actions for {value0}", { value0: props.name })}
                  />
                }
              >
                <EllipsisIcon className="size-3.5" />
              </MenuTrigger>
              <MenuPopup align="end">
                {ownedByProject ? null : (
                  <MenuItem onClick={() => props.onEdit(server)}>
                    <T>Edit…</T>
                  </MenuItem>
                )}
                {props.missing.length > 0 && !ownedByProject ? (
                  <MenuItem onClick={() => props.onAddEverywhere(server)}>
                    {gt("Add to {environments}", { environments: props.missing.join(", ") })}
                  </MenuItem>
                ) : null}
                {props.holders.some(signedIn) ? (
                  <MenuItem onClick={props.onSignOut}>
                    <T>Sign out</T>
                  </MenuItem>
                ) : null}
                {ownedByProject ? null : <MenuSeparator />}
                <MenuItem variant="destructive" onClick={props.onRemove}>
                  <T>Remove…</T>
                </MenuItem>
              </MenuPopup>
            </Menu>
          </div>
        </div>
      )}
    </div>
  );
}

/** Each environment keeps its own sign-in, so with several selected the button asks which one. */
function SignInButton(props: {
  readonly targets: ReadonlyArray<Holding>;
  readonly multiple: boolean;
  readonly name: string;
  readonly disabled: boolean;
}) {
  const gt = useGT();
  const start = useAtomCommand(serverEnvironment.startMcpServerOAuth, { reportFailure: false });
  const [state, setState] = useState<"idle" | "starting" | "opened">("idle");
  const signIn = async (target: Holding) => {
    const connection = readPreparedConnection(target.environmentId);
    if (connection === null) {
      toastManager.add({
        type: "error",
        title: gt("Reconnect to {value0} and try again.", { value0: target.label }),
      });
      return;
    }
    setState("starting");
    const result = await start({
      environmentId: target.environmentId,
      input: { name: props.name, redirectUri: mcpServerRedirectUri(connection.httpBaseUrl) },
    });
    if (result._tag !== "Success") {
      setState("idle");
      toastManager.add({
        type: "error",
        title: gt("Could not sign in to {value0}", { value0: props.name }),
        description: failureMessage(result.cause),
      });
      return;
    }
    // The environment's callback page finishes the sign-in, and settings then show it.
    setState("opened");
    await readLocalApi()?.shell.openExternal(result.value.authorizationUrl);
  };
  const [only] = props.targets;
  if (!props.multiple && only !== undefined) {
    return (
      <Button
        size="xs"
        variant="outline"
        disabled={props.disabled || state === "starting"}
        onClick={() => void signIn(only)}
      >
        {state === "starting" ? <Spinner size="xs" /> : null}
        {state === "opened" ? gt("Open sign-in again") : gt("Sign in")}
      </Button>
    );
  }
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button size="xs" variant="outline" disabled={props.disabled || state === "starting"} />
        }
      >
        {state === "starting" ? <Spinner size="xs" /> : null}
        <T>Sign in</T>
      </MenuTrigger>
      <MenuPopup align="end">
        {props.targets.map((target) => (
          <MenuItem key={target.environmentId} onClick={() => void signIn(target)}>
            {target.label}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}

function McpServerDialog(props: {
  readonly environments: ReadonlyArray<Holding>;
  readonly name: McpServerName | null;
  readonly server: McpServerConfig | null;
  readonly takenNames: ReadonlySet<string>;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onSave: (draft: McpServerDraft) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const id = useId();
  const [draft, setDraft] = useState(() => draftFromServer(props.name ?? "", props.server));
  const [submitted, setSubmitted] = useState(false);
  const update = (patch: Partial<McpServerDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const plan = serverFromDraft(draft, props.server, props.takenNames, messages);
  const problem = "problem" in plan ? plan.problem : null;
  const errorFor = (field: McpServerDraftProblem["field"]) =>
    submitted && problem?.field === field ? problem.message : undefined;
  const redirectUris = props.environments.flatMap((environment) => {
    const connection = readPreparedConnection(environment.environmentId);
    return connection === null
      ? []
      : [{ ...environment, uri: mcpServerRedirectUri(connection.httpBaseUrl) }];
  });
  const usesClientId = draft.clientId.trim() !== "";
  const { copyToClipboard } = useCopyToClipboard({
    onCopy: () => toastManager.add({ type: "success", title: gt("Redirect URI copied") }),
    onError: (error) =>
      toastManager.add({
        type: "error",
        title: gt("Could not copy the redirect URI"),
        description: error.message,
      }),
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) props.onClose();
      }}
    >
      <DialogPopup className="max-w-lg" showCloseButton={!props.busy}>
        <DialogHeader>
          <DialogTitle>
            {props.name === null
              ? gt("Add MCP server")
              : gt("Edit {value0}", { value0: props.name })}
          </DialogTitle>
          <DialogDescription>
            <T>Agent sessions get this server's tools when they start.</T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id={`${id}-form`}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              if ("server" in plan && !props.busy) props.onSave(draft);
            }}
          >
            {props.name === null ? (
              <Field label={gt("Name")} htmlFor={`${id}-name`} error={errorFor("name")}>
                <Input
                  id={`${id}-name`}
                  autoFocus
                  placeholder="linear"
                  maxLength={48}
                  spellCheck={false}
                  value={draft.name}
                  disabled={props.busy}
                  aria-invalid={errorFor("name") !== undefined}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
            ) : null}
            <Field label={gt("Transport")} htmlFor={`${id}-transport`}>
              <Select
                value={draft.transport}
                disabled={props.busy}
                onValueChange={(value) => {
                  if (value === "stdio" || value === "http") update({ transport: value });
                }}
              >
                <SelectTrigger id={`${id}-transport`}>
                  <SelectValue>
                    {draft.transport === "http" ? gt("Streamable HTTP") : gt("Command (stdio)")}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false}>
                  <SelectItem value="http">
                    <T>Streamable HTTP</T>
                  </SelectItem>
                  <SelectItem value="stdio">
                    <T>Command (stdio)</T>
                  </SelectItem>
                </SelectPopup>
              </Select>
            </Field>
            {draft.transport === "stdio" ? (
              <>
                <Field label={gt("Command")} htmlFor={`${id}-command`} error={errorFor("command")}>
                  <Input
                    id={`${id}-command`}
                    placeholder="npx"
                    spellCheck={false}
                    value={draft.command}
                    disabled={props.busy}
                    aria-invalid={errorFor("command") !== undefined}
                    onChange={(event) => update({ command: event.target.value })}
                  />
                </Field>
                <Field
                  label={gt("Arguments")}
                  htmlFor={`${id}-args`}
                  hint={gt("One argument per line.")}
                >
                  <Textarea
                    id={`${id}-args`}
                    rows={3}
                    placeholder={"-y\n@modelcontextprotocol/server-filesystem"}
                    spellCheck={false}
                    value={draft.args}
                    disabled={props.busy}
                    onChange={(event) => update({ args: event.target.value })}
                  />
                </Field>
                <SecretEntries
                  label={gt("Variables")}
                  noun="variable"
                  // oxlint-disable-next-line t3code/no-untranslated-copy -- environment variable example, not prose
                  keyPlaceholder="VARIABLE_NAME"
                  entries={draft.env}
                  busy={props.busy}
                  onChange={(env) => update({ env })}
                />
              </>
            ) : (
              <>
                <Field label="URL" htmlFor={`${id}-url`} error={errorFor("url")}>
                  <Input
                    id={`${id}-url`}
                    type="url"
                    placeholder="https://mcp.example.com/mcp"
                    spellCheck={false}
                    value={draft.url}
                    disabled={props.busy}
                    aria-invalid={errorFor("url") !== undefined}
                    onChange={(event) => update({ url: event.target.value })}
                  />
                </Field>
                <SecretEntries
                  label={gt("Headers")}
                  noun="header"
                  // oxlint-disable-next-line t3code/no-untranslated-copy -- HTTP header example, not prose
                  keyPlaceholder="X-Api-Key"
                  entries={draft.headers}
                  busy={props.busy}
                  onChange={(headers) => update({ headers })}
                />
                <Field label={gt("Authentication")} htmlFor={`${id}-auth`}>
                  <Select
                    value={draft.oauth ? "oauth" : "none"}
                    disabled={props.busy}
                    onValueChange={(value) => update({ oauth: value === "oauth" })}
                  >
                    <SelectTrigger id={`${id}-auth`}>
                      <SelectValue>{draft.oauth ? gt("OAuth") : gt("None")}</SelectValue>
                    </SelectTrigger>
                    <SelectPopup alignItemWithTrigger={false}>
                      <SelectItem value="none">
                        <T>None</T>
                      </SelectItem>
                      <SelectItem value="oauth">
                        <T>OAuth</T>
                      </SelectItem>
                    </SelectPopup>
                  </Select>
                </Field>
                {draft.oauth ? (
                  <>
                    <Field
                      label={gt("Client ID")}
                      htmlFor={`${id}-client-id`}
                      hint={
                        usesClientId
                          ? undefined
                          : gt("Optional. Without one, E4 Code registers itself with the server.")
                      }
                    >
                      <Input
                        id={`${id}-client-id`}
                        placeholder={gt("For a client registered with the server")}
                        spellCheck={false}
                        value={draft.clientId}
                        disabled={props.busy}
                        onChange={(event) => update({ clientId: event.target.value })}
                      />
                    </Field>
                    {usesClientId ? (
                      <Field label={gt("Client secret")} htmlFor={`${id}-client-secret`}>
                        <SecretInput
                          id={`${id}-client-secret`}
                          configured={draft.clientSecret.saved}
                          placeholder={gt("None, for a public client")}
                          value={draft.clientSecret.saved ? "" : draft.clientSecret.value}
                          disabled={props.busy}
                          onChange={(event) =>
                            update({ clientSecret: { value: event.target.value, saved: false } })
                          }
                        />
                      </Field>
                    ) : null}
                    <Field
                      label={gt("Scopes")}
                      htmlFor={`${id}-scopes`}
                      hint={gt("Space-separated. Leave empty for the scopes the server asks for.")}
                    >
                      <Input
                        id={`${id}-scopes`}
                        spellCheck={false}
                        value={draft.scopes}
                        disabled={props.busy}
                        onChange={(event) => update({ scopes: event.target.value })}
                      />
                    </Field>
                    {usesClientId
                      ? redirectUris.map((redirect) => (
                          <Field
                            key={redirect.environmentId}
                            label={
                              redirectUris.length > 1
                                ? gt("Redirect URI on {value0}", { value0: redirect.label })
                                : gt("Redirect URI")
                            }
                            hint={gt("Register it with the client.")}
                          >
                            <div className="flex min-w-0 items-center gap-1 rounded-md border border-border/70 bg-muted/40 py-0.5 pr-0.5 pl-2">
                              <code className="min-w-0 flex-1 truncate font-mono text-2xs text-foreground">
                                {redirect.uri}
                              </code>
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost-muted"
                                      className="shrink-0"
                                      aria-label={gt("Copy redirect URI")}
                                      onClick={() => copyToClipboard(redirect.uri, undefined)}
                                    />
                                  }
                                >
                                  <CopyIcon className="size-3" />
                                </TooltipTrigger>
                                <TooltipPopup side="top">
                                  <T>Copy redirect URI</T>
                                </TooltipPopup>
                              </Tooltip>
                            </div>
                          </Field>
                        ))
                      : null}
                  </>
                ) : null}
              </>
            )}
          </form>
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button variant="outline" disabled={props.busy} onClick={props.onClose}>
            <T>Cancel</T>
          </Button>
          <Button
            type="submit"
            form={`${id}-form`}
            disabled={props.busy || (submitted && problem !== null)}
          >
            {props.busy ? <Spinner size="xs" /> : null}
            {props.name === null ? gt("Add server") : gt("Save changes")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function Field(props: {
  readonly label: string;
  readonly htmlFor?: string;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={props.htmlFor}>{props.label}</Label>
      {props.children}
      {props.error === undefined ? null : (
        <p role="alert" className="text-xs text-destructive">
          {props.error}
        </p>
      )}
      {props.hint === undefined ? null : (
        <p className="text-xs text-muted-foreground">{props.hint}</p>
      )}
    </div>
  );
}

/** Name and value rows whose values the environment keeps as secrets. */
function SecretEntries(props: {
  readonly label: string;
  readonly noun: string;
  readonly keyPlaceholder: string;
  readonly entries: ReadonlyArray<VariableDraft>;
  readonly busy: boolean;
  readonly onChange: (entries: ReadonlyArray<VariableDraft>) => void;
}) {
  const gt = useGT();
  const set = (index: number, entry: VariableDraft) =>
    props.onChange(props.entries.map((current, at) => (at === index ? entry : current)));
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{props.label}</Label>
        <Button
          type="button"
          size="xs"
          variant="ghost-muted"
          disabled={props.busy}
          onClick={() =>
            props.onChange([
              ...props.entries,
              { id: randomUUID(), key: "", value: "", saved: false, sensitive: true },
            ])
          }
        >
          <PlusIcon className="size-3" />
          {props.noun === "variable" ? gt("Add variable") : gt("Add header")}
        </Button>
      </div>
      {props.entries.map((entry, index) => (
        <div key={entry.id} className="flex min-w-0 items-center gap-1.5">
          <Input
            size="sm"
            font="mono"
            className="w-2/5"
            aria-label={gt("{label} name {index}", { label: props.label, index: index + 1 })}
            placeholder={props.keyPlaceholder}
            spellCheck={false}
            value={entry.key}
            disabled={props.busy}
            // The saved value is stored under the old name, so a renamed entry needs a new one.
            onChange={(event) =>
              set(
                index,
                entry.saved
                  ? { ...entry, key: event.target.value, value: "", saved: false }
                  : { ...entry, key: event.target.value },
              )
            }
          />
          <SecretInput
            size="sm"
            font="mono"
            className="min-w-0 flex-1"
            aria-label={gt("{label} value {index}", { label: props.label, index: index + 1 })}
            placeholder={gt("Value")}
            configured={entry.saved}
            value={entry.saved ? "" : entry.value}
            disabled={props.busy}
            onChange={(event) =>
              set(index, { ...entry, value: event.target.value, saved: false, sensitive: true })
            }
          />
          <Button
            type="button"
            size="icon-micro"
            variant="ghost-destructive"
            aria-label={
              props.noun === "variable"
                ? gt("Remove variable {name}", { name: entry.key || index + 1 })
                : gt("Remove header {name}", { name: entry.key || index + 1 })
            }
            disabled={props.busy}
            onClick={() => props.onChange(props.entries.filter((_, at) => at !== index))}
          >
            <XIcon className="size-3" />
          </Button>
        </div>
      ))}
      {props.entries.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          <T>Values are stored separately and never returned to the app.</T>
        </p>
      ) : null}
    </div>
  );
}
