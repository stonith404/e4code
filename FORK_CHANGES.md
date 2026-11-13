# Fork changes

E4 Code is a personal fork of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). Each patch on top of upstream is listed here by commit subject.

## feat(desktop): rebrand fork as E4 Code

Lets E4 Code install next to T3 Code without sharing state.

- App ID `com.eliasschneider.e4code`, product name "E4 Code" (no "Beta" suffix; nightlies stay "E4 Code (Nightly)").
- Data in `~/.e4` and Electron profile `e4code` instead of `~/.t3` and `t3code-v2`. SSH launch state and pinned runtimes also use `~/.e4`, including dangling-home symlink recovery; remote installer suggestions install E4. SSH agent-device hosts and pinned tools use `~/.e4/device` too.
- Linux executable, desktop entry and `.deb` package renamed to `e4code`; packaged WM class matches the E4 desktop identity; upstream’s unused runtime `--class` switch stays removed. Updatable AppImages use versionless `E4-Code` / `E4-Code-Nightly` names, retaining upstream’s old-path restoration after an update.
- Desktop updates, CLI archives, the install scripts (including remote setup commands and the CLI self-install fallback), release links and the GitHub star prompt point at `stonith404/e4code`.
- Windows installer running-app prompts recognize E4 Code and E4 Code (Nightly), retaining upstream's legacy-name detection.
- Managed policy uses E4-specific files, macOS preference domain, Windows registry key and generated policy templates, so T3 Code can be managed separately. Startup profiles go to `.e4/startup-profiles`.
- Web bootstrap, startup readiness pages and runtime titles use E4 branding and channel labels, retaining upstream’s thread/project window titles. New camera/microphone permission guidance names E4 in macOS settings; mobile MCP compatibility copy and provider-setting upgrade guidance name the E4 server. Linux AppImage URL-handler scripts identify E4 while retaining upstream's no-new-privileges launcher.
- Standalone server, sudo browser setup and shell/PowerShell installer defaults use `~/.e4` too; workflow instructions point at the E4 home. Worktree-local development homes remain `.t3`.
- Tests updated to the new names; new macOS Apple Events permission copy uses E4 too. Operational docs follow the moved startup-profiling and SSH/state paths.
- `README.md` opens with a short fork section listing the user-facing patches, and `AGENTS.md` ends with the fork's rules for agents.

## feat(branding): E4 wordmark in app icons and logos

Keeps upstream's three icon designs (black production, night-sky nightly, blueprint dev) and swaps the T3 wordmark for a geometric E4.

- `text.svg` in the dev, nightly and prod Icon Composer projects carries the E4 mark; the dev `annotations.svg` dimension lines follow the new glyphs.
- iOS, universal, Windows, web favicon and Android assets regenerated with `icons:export` and `icons:export:android`. The macOS pre-Tahoe PNGs are composed from the universal export (824 body inset 100, soft shadow) because the export only works in the Icon Composer GUI.
- Android monochrome mark shares the generated E4 adaptive foreground and its safe-zone sizing; the notification mark is redrawn by hand at the same bounds as upstream's T3 silhouette. Launch screens stay logo-free as in upstream; the removed splash assets are not restored.
- Installable web icons (192 and 512 pixels) use the E4 mark for every channel; these are resized from the universal E4 exports.
- `T3Wordmark` in web and mobile, the mobile widget mark, `assets/prod/logo.svg`, the DMG backgrounds and the mobile showcase favicon use the E4 path. Component and file names stay as upstream's to keep syncs small.

## ci: add E4 release workflow

`e4-release.yml` replaces upstream's `release.yml`, which only runs in pingdotgg/t3code. It reuses `release-desktop.yml` on GitHub-hosted runners without T3 Connect, npm, AUR, web, mobile or Discord publishing. Nightlies run hourly when main has changed (at least 6 hours apart). Stable releases come from a `vX.Y.Z` tag, a manual dispatch, or every Monday at 02:00 UTC from the latest nightly, before that day's upstream sync rebases main. The Monday run skips a week whose nightly version already has a release. A manual dispatch can set `skip_checks` to skip the release quality checks and tests. Upstream's other workflows are disabled in the repository settings.

macOS builds are ARM64 only, on macOS 15 runners to avoid the macOS 26 ARM64 capacity queue.

Upstream syncs rebase these patches onto upstream's main, so `check-nightly-release.cjs` also releases a main that diverged from the last nightly, instead of skipping it.

## ci(desktop): sign macOS builds with a self-signed identity

Lets the in-app updater install new builds on Macs that trust the fork's certificate. Squirrel.Mac only swaps in an update whose signature matches the running app, which ad hoc builds never do.

- `.github/actions/import-mac-signing-identity` imports `CSC_LINK` into a keychain, trusts it as a root when it is self-signed (otherwise macOS lists no valid identity) and returns the identity name. The CLI archive and desktop jobs both use it.
- When `CSC_LINK` is set but the Apple notarization secrets are not, the desktop job passes the identity as `T3CODE_DESKTOP_MAC_SIGN_IDENTITY`. `build-desktop-artifact.ts` then sets `mac.identity` with hardened runtime and notarization off, instead of upstream's `--signed` path that needs a provisioning profile.
- The CLI's imported identity is passed to both archive signing and the deferred notarization gate, preserving upstream's parallel notarization and publication safety check.
- Gatekeeper still shows the unverified-developer dialog on first launch, since only notarized Developer ID builds skip it.
- Each Mac that should receive in-app updates trusts the certificate once: `security add-trusted-cert -r trustRoot -p codeSign -k ~/Library/Keychains/login.keychain-db e4code-signing.cert.pem`. The first switch from an ad hoc build to a signed one is a manual DMG install.

## feat(review): review local changes with marks and guides

A **Review** surface in the right panel (`+` menu, `R`, or the thread details **Review** item) for a thread's local changes, laid out like GitKraken: changed files in a sidebar, one whole file at a time beside it. The diff panel is upstream's. Opening Review maximizes the panel when it was last left maximized on the Review tab (`t3code.reviewMaximized`), including when upstream’s maximize shortcut opens a closed Review panel, and a maximized Review collapses the thread sidebar until it is restored. The surface opens with the file sidebar focused, where `↑`/`↓` step through files, `R` toggles Reviewed and `M` toggles Check later.

- Scopes **Changes**, **Uncommitted** and **Unpushed**: commits ahead of the upstream, or of the base branch when there is none (`review.getDiffPreview` with `unpushed: true`). The base branch is always the automatic one. The chosen scope is remembered per thread, and until one is chosen it follows the diff panel (Uncommitted, otherwise Changes). Unpushed includes upstream's change-type metadata, keeping added, deleted and renamed sidebar icons accurate before patches load.
- The sidebar shows the files as a list (change-type icon, start-truncated path) or a tree; in both, reviewed files are dimmed, flagged files highlighted, and only the selected file shows its mark icon (the tree through `:has()` on its decoration icons in `pierre-tree-theme.ts`). It resizes like the file explorer (`t3code.reviewSidebarWidth`). The selected file renders with Pierre's `expandUnchanged`, loading full contents through `loadDiffFiles` into a copy of the shared parsed diff, and scrolls to its first change once loaded. A strip beside it marks where the file changed (`reviewOverview.ts`), and clicking it scrolls there. Line comments go to the composer as in the diff panel, with the same environment and project context for dictation. Large diffs load per file through `useReviewFilePatches`.
- In the working-tree scopes the shown file is always editable unless it is deleted or its patch was truncated. Pierre edits only complete diffs and cannot complete a new file's patch, so `reviewDiff.ts` rebuilds it from the patch's one hunk. `AnnotatableCodeView` passes an `edit` flag and `onItemEditChange` through to Pierre's CodeView, and edits save through the file editor's save sessions, which refresh the diff once confirmed. While a save is pending the shown diff stays pinned, because Pierre replaces the edited document with any new diff.
- Per-file **Reviewed** and **Check later** marks, stored client-side per thread and scope (`t3code:review-marks:v1`). A reviewed file whose diff blobs change reads as **Changed**. Shown in the file header, the sidebar and the panel header.
- The sidebar's **Review guide** view: a Markdown summary (with a mermaid diagram when it helps) and the changed files grouped in reading order, which the previous/next buttons then follow. It reuses the PR review guide writer (including project-specific provider fallback settings and resolving configured launch paths from the original project, not the scratch checkout) and its coverage normalization on a snapshot of the local changes (a checkpoint commit in a temporary worktree), with its own prompt. Generation failures keep a short model-settings hint and expandable diagnostics, so retry stays reachable. Guides are kept under `review-guides/` in the state directory, keyed by workspace, scope and base ref (`review.getGuide`, `review.generateGuide`).
- The thread details **Changes** row follows the diff panel's selected scope: Uncommitted uses the working-tree totals and a turn its checkpoint totals, both already on the client. Any other selection, such as a commit or a tool call, falls back to upstream's branch Changes totals: `resolveChangesTotals` with upstream's branch-range diff preview, so the remembered base ref and hidden whitespace count as in the diff panel, and upstream's dirty-working-tree totals when branch totals are empty. Deleting a thread clears its saved review scope along with upstream's panel state.
- Web and desktop only.

Review's Unpushed scope follows upstream's non-minimizing diff algorithm too. Guide RPCs preserve Unicode whitespace in Git refs, following upstream's ref codec. Saved guide groups preserve filenames' edge whitespace too, following upstream's PR guide path codec. UI copy uses upstream's translation hooks and catalogs; scope identity stays independent of translated labels.

## feat(settings): manage MCP servers and sign in with OAuth

Settings → MCP servers adds, edits, toggles and removes upstream's `mcpServers` per environment, and signs HTTP servers in with OAuth.

- The page edits upstream's keyed `mcpServers` and its per-project switches in `projectSettingsOverrides`; servers a project defines itself, such as ones an agent added, show with a toggle and Remove. Typed variable and header values are sensitive, so upstream's secret store keeps them.
- `oauth` on upstream's `McpServerConfig` (`packages/contracts/src/mcpServer.ts`) holds the client and the session; `settingsSecrets.ts` keeps the client secret and session in the secret store under the slot names from before upstream's keyed servers, and clears them when the server URL changes.
- Upstream's own `oauth` on the HTTP transport is a registered client that providers sign in with themselves; it stays separate from the fork's `McpServerOAuthSignIn`, and the page keeps it when it saves a server.
- `McpServers` discovers metadata (RFC 9728/8414), runs PKCE through `/oauth/mcp-servers/callback` and refreshes the session. Without a client ID it signs in as the client ID metadata document at `https://e4.elias.li/mcp-client.json` when the server accepts one and the redirect is loopback, and otherwise registers a client per sign-in (RFC 7591).
- `ProviderSessionManager` passes each session's tools through `McpServers.proxied`, which points signed-in OAuth servers at `/mcp-servers/<name>` with the session's T3 credential and leaves out ones not signed in, so every provider that gets upstream's servers gets them and the tokens stay on the server. The proxy forwards only to a server the thread's sessions get.
- `legacyMcpServers.ts` reads a settings file from the fork's earlier list format in upstream's shape, lowercasing names; OAuth sign-ins carry over, env and header values have to be entered again.
- With several environments in the settings scope, the page merges their servers by name and writes each change to every environment. `draftForEnvironment` drops saved secrets an environment does not hold, and sign-in stays per environment.
- Web only; the mobile app has no MCP server screen. Upstream's in-thread MCP sign-in (#39921) stays: it signs in servers from the agents' own config, while servers managed here sign in through the environment's proxy.

UI copy uses upstream's translated settings APIs and catalogs, with English fallback for new entries.

## feat(settings): show threads on a Clawdmeter desk display

Settings → General → **Clawdmeter** shows the environment's threads on a [Clawdmeter](https://github.com/HermannBjorgvin/Clawdmeter) ESP32 display paired with its computer over Bluetooth, with no companion app.

- `clawdmeterEnabled` in server settings (default off). `ClawdmeterService` follows it, so the server only loads `@stoprocent/noble` and touches Bluetooth while it is on.
- `ClawdmeterLink` scans for the board's service, connects, writes JSON to its RX characteristic with response, and follows its TX (`dismiss`) and REQ (send everything again) notifications. It reconnects every 10 s while the board is away, and skips the disconnect call for a board that already left, since noble never settles it on macOS.
- `ClawdmeterDisplay` turns the thread list into the firmware's sessions-only payload: up to six `ss` tiles, with states from `projectThreadAwarenessV2` (needs you, working, done for a minute, then idle until settled), `e`/`es` turn events, `m`/`x` alerts for pending requests and failed runs, and an `rp` heartbeat every minute.
- Bluetooth bindings load on demand through `createRequire`, so standalone CLI builds can resolve the packaged native dependency.
- The desktop app declares `NSBluetoothAlwaysUsageDescription`, since the server runs inside it.
- Web and desktop only; the mobile app has no setting for it.

The settings row and search index use upstream's translation hooks and catalogs, with English fallback for new entries.

## feat(telemetry): turn product analytics off by default

The server no longer sends product usage events to upstream's product analytics ingest unless `T3CODE_TELEMETRY_ENABLED=true`. `AnalyticsService` defaults consent to false while retaining upstream’s `DO_NOT_TRACK` override and shell-discovery gating, and the onboarding and About copy say so. Relay and mobile tracing already stay off in E4 builds, which carry no relay tracing config.

## feat(composer): bring back plan mode

Upstream's #33131 dropped plan mode from the composer along with its Labs toggle. This patch restores the plan-mode parts of that commit and always offers them, so there is no setting.

- Web: the Build/Plan chip in the composer and its overflow menu, `/plan` and `/default`, Shift+Tab, the plan follow-up banner, and Implement, Refine and Implement in a new thread (`useProposedPlanSend`). Queued, resumed and multi-model sends carry the thread's interaction mode again.
- Mobile: `/plan` and `/default` on threads and New task, and sends use the draft's interaction mode. `resolveProviderInteractionMode` in `thread-outbox-model` is exported for this.
- Providers with `showInteractionModeToggle: false` still run in build mode and show no toggle.
- The OpenCode plan agent stays hidden from the traits picker unless selected, as upstream has it.
- User docs: a Plan mode section in `composer.md` and the per-provider notes.

UI copy uses upstream's translation hooks and catalogs (English fallback for new entries), and plan feedback retains upstream's structured citation records.
