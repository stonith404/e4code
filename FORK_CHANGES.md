# Fork changes

E4 Code is a personal fork of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). Each patch on top of upstream is listed here by commit subject.

## feat(desktop): rebrand fork as E4 Code

Lets E4 Code install next to T3 Code without sharing state.

- App ID `com.eliasschneider.e4code`, product name "E4 Code" (no "Beta" suffix; nightlies stay "E4 Code (Nightly)").
- Data in `~/.e4` and Electron profile `e4code` instead of `~/.t3` and `t3code-v2`. SSH launch state and pinned runtimes also use `~/.e4`, including dangling-home symlink recovery; the WSL runtime cache, and the `current` link the in-distro `t3` command follows, default to `~/.e4/wsl-runtime`; remote installer suggestions install E4. SSH agent-device hosts and pinned tools use `~/.e4/device` too.
- Linux executable, desktop entry and `.deb` package renamed to `e4code`; packaged WM class matches the E4 desktop identity; upstream’s unused runtime `--class` switch stays removed. Updatable AppImages use versionless `E4-Code` / `E4-Code-Nightly` names, retaining upstream’s old-path restoration after an update.
- Desktop updates, CLI archives, the install scripts (including remote setup commands and the CLI self-install fallback), release links and the GitHub star prompt point at `stonith404/e4code`.
- Windows installer running-app prompts recognize E4 Code and E4 Code (Nightly), retaining upstream's legacy-name detection.
- Managed policy uses E4-specific files, macOS preference domain, Windows registry key and generated policy templates, so T3 Code can be managed separately. The saved copy of a remote policy is in `~/.e4` too. Startup profiles go to `.e4/startup-profiles`.
- Web bootstrap, startup readiness pages and runtime titles use E4 branding and channel labels, retaining upstream’s thread/project window titles. New camera/microphone permission guidance names E4 in macOS settings; mobile MCP compatibility copy names the E4 server. Linux AppImage URL-handler scripts identify E4 while retaining upstream's no-new-privileges launcher.
- Standalone server, sudo browser setup, shell/PowerShell installer defaults and the custom-frontend Vite signing keys (`~/.e4/frontend-keys`) use `~/.e4` too; workflow instructions point at the E4 home. Worktree-local development homes remain `.t3`.
- Tests updated to the new names; new macOS Apple Events permission copy uses E4 too. Operational docs follow the moved startup-profiling and SSH/state paths.
- `README.md` opens with a short fork section listing the user-facing patches, and `AGENTS.md` ends with the fork's rules for agents.

## feat(branding): E4 wordmark in app icons and logos

Keeps upstream's three icon designs (black production, night-sky nightly, blueprint dev) and swaps the T3 wordmark for a geometric E4.

- `text.svg` in the dev, nightly and prod Icon Composer projects carries the E4 mark; the dev `annotations.svg` dimension lines follow the new glyphs.
- iOS, universal, Windows, web favicon and Android assets regenerated with `icons:export` and `icons:export:android`. The macOS pre-Tahoe PNGs are composed from the universal export (824 body inset 100, soft shadow) because the export only works in the Icon Composer GUI.
- Android monochrome mark shares the generated E4 adaptive foreground and its safe-zone sizing; the notification mark is redrawn by hand at the same bounds as upstream's T3 silhouette. Launch screens stay logo-free as in upstream; the removed splash assets are not restored.
- Installable web icons (192 and 512 pixels) use the E4 mark for every channel; these are resized from the universal E4 exports.
- `T3Wordmark` in web and mobile, the mobile widget mark, the mobile welcome-motion mark (`welcome-motion/mark.png`, rendered white from the E4 path at upstream’s bounds), `assets/prod/logo.svg`, the DMG backgrounds and the mobile showcase favicon use the E4 path. Component and file names stay as upstream's to keep syncs small.

## ci: add E4 release workflow

`e4-release.yml` replaces upstream's `release.yml`, which only runs in pingdotgg/t3code. It reuses `release-desktop.yml` on GitHub-hosted runners, without T3 Connect, npm, AUR, web, mobile or Discord publishing. macOS builds go through upstream's Developer ID signing and notarization, configured by the repository's Apple secrets; `CLERK_PASSKEY_RP_DOMAINS` is set only because that path requires a passkey domain. Windows builds are unsigned. Nightlies run hourly when main has changed (at least 6 hours apart). Stable releases come from a `vX.Y.Z` tag, a manual dispatch, or every Monday at 02:00 UTC from the latest nightly, before that day's upstream sync rebases main. The Monday run skips a week whose nightly version already has a release. A manual dispatch can set `skip_checks` to skip the release quality checks and tests. Upstream's other workflows are disabled in the repository settings.

macOS builds are ARM64 only. GitHub cancels a job that no hosted runner picks up within about 15 minutes, which happens often on macOS ARM64, so the run then dispatches a run that waits 30 minutes and reruns its failed jobs, up to 10 attempts.

Upstream syncs rebase these patches onto upstream's main, so `check-nightly-release.cjs` also releases a main that diverged from the last nightly, instead of skipping it, and a stable release builds the latest nightly's commit even when main no longer contains it.

## feat(review): review local changes with marks and guides

A **Review** surface in the right panel (`+` menu, `R`, or the thread details **Review** item) for a thread's local changes, laid out like GitKraken: changed files in a sidebar, one whole file at a time beside it. The diff panel is upstream's. Opening Review maximizes the panel when it was last left maximized on the Review tab (`t3code.reviewMaximized`), including when upstream’s maximize shortcut opens a closed Review panel, and a maximized Review collapses the thread sidebar until it is restored. The surface opens with the file sidebar focused, where `↑`/`↓` step through files, `R` toggles Reviewed and `M` toggles Check later.

- Scopes **Changes**, **Uncommitted** and **Unpushed**: commits ahead of the upstream, or of the base branch when there is none (`review.getDiffPreview` with `unpushed: true`). The base branch is always the automatic one. The chosen scope is remembered per thread, and until one is chosen it follows the diff panel (Uncommitted, otherwise Changes). Unpushed includes upstream's change-type metadata, keeping added, deleted and renamed sidebar icons accurate before patches load.
- The sidebar shows the files as a list (change-type icon, start-truncated path) or a tree; in both, reviewed files are dimmed, flagged files highlighted, and only the selected file shows its mark icon (the tree through `:has()` on its decoration icons in `pierre-tree-theme.ts`). It resizes like the file explorer (`t3code.reviewSidebarWidth`). The selected file renders with Pierre's `expandUnchanged`, loading full contents through `loadDiffFiles` into a copy of the shared parsed diff, and scrolls to its first change once loaded. A strip beside it marks where the file changed (`reviewOverview.ts`), and clicking it scrolls there. Line comments go to the composer as in the diff panel, with the same environment and project context for dictation. Large diffs load lazily through upstream's `useReviewFilePatches`, which reads files in groups where the server supports it; Unpushed groups are read from the commits alone, like commit groups.
- In the working-tree scopes the shown file is always editable unless it is deleted or its patch was truncated. Pierre edits only complete diffs and cannot complete a new file's patch, so `reviewDiff.ts` rebuilds it from the patch's one hunk. `AnnotatableCodeView` passes an `edit` flag and `onItemEditChange` through to Pierre's CodeView, and edits save through the file editor's save sessions, which refresh the diff once confirmed. While a save is pending the shown diff stays pinned, because Pierre replaces the edited document with any new diff.
- Per-file **Reviewed** and **Check later** marks, stored client-side per thread and scope (`t3code:review-marks:v1`). A reviewed file whose diff blobs change reads as **Changed**. Shown in the file header, the sidebar and the panel header.
- The sidebar's **Review guide** view: a Markdown summary (with a mermaid diagram when it helps) and the changed files grouped in reading order, which the previous/next buttons then follow. It reuses the PR review guide writer (including project-specific provider fallback settings and resolving configured launch paths from the original project, not the scratch checkout) and its coverage normalization on a snapshot of the local changes (a checkpoint commit in a temporary worktree under the worktree location setting, as upstream does for PR guides), with its own prompt. Generation failures keep a short model-settings hint and expandable diagnostics, so retry stays reachable. Guides are kept under `review-guides/` in the state directory, keyed by workspace, scope and base ref (`review.getGuide`, `review.generateGuide`).
- The thread details **Changes** row follows the diff panel's selected scope: Uncommitted uses the working-tree totals and a turn (or upstream’s Latest turn scope, once the thread has one) its checkpoint totals, both already on the client. Any other selection, such as a commit or a tool call, falls back to upstream's branch Changes totals: `resolveChangesTotals` with upstream's branch-range diff preview, so the remembered base ref and hidden whitespace count as in the diff panel, and upstream's dirty-working-tree totals when branch totals are empty. Deleting a thread clears its saved review scope along with upstream's panel state.
- Web and desktop only.

The thread details **Review** item hides with upstream's Changes row while a new worktree draft still points at the project checkout. Review's Unpushed scope follows upstream's non-minimizing diff algorithm too. Guide RPCs preserve Unicode whitespace in Git refs, following upstream's ref codec. Saved guide groups preserve filenames' edge whitespace too, following upstream's PR guide path codec. UI copy uses upstream's translation hooks and catalogs; scope identity stays independent of translated labels.

## feat(settings): show threads on a Clawdmeter desk display

Settings → General → **Clawdmeter** shows the environment's threads on a [Clawdmeter](https://github.com/HermannBjorgvin/Clawdmeter) ESP32 display paired with its computer over Bluetooth, with no companion app.

- `clawdmeterEnabled` in server settings (default off). `ClawdmeterService` follows it, so the server only loads `@stoprocent/noble` and touches Bluetooth while it is on.
- `ClawdmeterLink` scans for the board's service, connects, writes JSON to its RX characteristic with response, and follows its TX (`dismiss`) and REQ (send everything again) notifications. It reconnects every 10 s while the board is away, and skips the disconnect call for a board that already left, since noble never settles it on macOS.
- `ClawdmeterDisplay` turns the thread list into the firmware's sessions-only payload: up to six `ss` tiles, with states from `projectThreadAwarenessV2` (needs you, working, done for a minute, then idle until settled), `e`/`es` turn events, `m`/`x` alerts for pending requests and failed runs, and an `rp` heartbeat every minute.
- Bluetooth bindings load on demand through `createRequire`, so standalone CLI builds can resolve the packaged native dependency.
- Linux desktop builds leave out noble's Android and 32-bit ARM prebuilds, which upstream's packaged payload validation rejects as wrong-arch natives.
- The desktop app declares `NSBluetoothAlwaysUsageDescription`, since the server runs inside it.
- Web and desktop only; the mobile app has no setting for it.

The settings row and search index use upstream's translation hooks and catalogs, with English fallback for new entries.

## feat(telemetry): turn product analytics off by default

`DEFAULT_TELEMETRY_TIER` is `off` instead of upstream's `minimal`, so usage events, connection traces, error reports and agent feedback delivery stay off until someone picks a level in Settings → General → Privacy & telemetry or sets `T3CODE_TELEMETRY_TIER` or `T3CODE_TELEMETRY_ENABLED=true`. Upstream's precedence, locks and level sync between hosts are unchanged. The onboarding and About copy say so.

## feat(composer): bring back plan mode

Upstream's #33131 dropped plan mode from the composer along with its Labs toggle. This patch restores the plan-mode parts of that commit and always offers them, so there is no setting.

- Web: the Build/Plan chip in the composer and its overflow menu, `/plan` and `/default`, Shift+Tab, the plan follow-up banner, and Implement, Refine and Implement in a new thread (`useProposedPlanSend`, which keeps the `createThread` command upstream removed, because a launched thread cannot link its source plan). Queued, resumed and multi-model sends carry the thread's interaction mode again.
- Mobile: `/plan` and `/default` on threads and New task, and sends use the draft's interaction mode. `resolveProviderInteractionMode` in `thread-outbox-model` is exported for this.
- Providers with `showInteractionModeToggle: false` still run in build mode and show no toggle.
- The OpenCode plan agent stays hidden from the traits picker unless selected, as upstream has it.
- User docs: a Plan mode section in `composer.md` and the per-provider notes.

UI copy uses upstream's translation hooks and catalogs (English fallback for new entries), and plan feedback retains upstream's structured citation records.

## feat(mcp): sign in with a client ID metadata document

Signs E4 Code in to MCP servers whose authorization server takes a client ID metadata document (CIMD) instead of dynamic client registration, such as Umpteenth. Where the metadata sets `client_id_metadata_document_supported`, the client ID is `https://e4.elias.li/mcp-client.json`, ahead of registration; a client ID in the server's settings still wins. Registration sends the same name, URI and grant settings as that document, as "E4 Code" instead of "T3 Code". The hosted document must list `http://127.0.0.1/callback` as a redirect URI, since the sign-in uses a random loopback port.

## feat(usage): hide individual limits

Each limit card in a provider's section on Usage → Limits has a hide button that appears on hover (always on touch screens). Hidden limits are remembered per browser in the Usage page preferences next to the hidden providers, keyed by provider, window kind and window id. A Show hidden button under the provider's cards brings that provider's limits back. Web and desktop only; the mobile Usage screen is unchanged.

## fix(mcp): use a subdomain's linked icon before its parent domain's favicon

An MCP server whose `/favicon.ico` isn't an image, such as an app that answers every path with its page, gets the icon its home page links to with `<link rel="icon">` before E4 Code falls back to the registrable domain's favicon. The linked icon follows the same rules as an advertised one: inline data or the same origin only.
