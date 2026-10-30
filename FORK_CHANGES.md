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
- `Assets.car` in `assets/prod` and `assets/nightly`, which macOS 26 and newer use instead of the `.icns`, is compiled from the E4 projects with the `actool` command in `assets/README.md`. Rebuild both on a Mac when upstream changes them.
- Android monochrome mark shares the generated E4 adaptive foreground and its safe-zone sizing; the notification mark is redrawn by hand at the same bounds as upstream's T3 silhouette. Launch screens stay logo-free as in upstream; the removed splash assets are not restored.
- Installable web icons (192 and 512 pixels) use the E4 mark for every channel; these are resized from the universal E4 exports.
- `T3Wordmark` in web and mobile, the mobile widget mark, the mobile welcome-motion mark (`welcome-motion/mark.png`, rendered white from the E4 path at upstream’s bounds), `assets/prod/logo.svg`, the DMG backgrounds and the mobile showcase favicon use the E4 path. Component and file names stay as upstream's to keep syncs small.

## ci: add E4 release workflow

`e4-release.yml` replaces upstream's `release.yml`, which only runs in pingdotgg/t3code. It reuses `release-desktop.yml` on GitHub-hosted runners, without T3 Connect, npm, AUR, web, mobile or Discord publishing. macOS builds go through upstream's Developer ID signing and notarization, configured by the repository's Apple secrets; `CLERK_PASSKEY_RP_DOMAINS` is set only because that path requires a passkey domain. Windows builds are unsigned, so upstream's signing requirement for stable and nightly builds in `release-desktop.yml` applies to macOS only. Nightlies run hourly when main has changed (at least 6 hours apart). Stable releases come from a `vX.Y.Z` tag, a manual dispatch, or every Monday at 02:00 UTC from the latest nightly, before that day's upstream sync rebases main. The Monday run skips a week whose nightly version already has a release. A manual dispatch can set `skip_checks` to skip the release quality checks and tests. Upstream's other workflows are disabled in the repository settings. `client-runtime` tests get a 60s timeout because its benchmarks can exceed Vitest's default 5s on these smaller runners.

macOS builds are ARM64 only. GitHub cancels a job that no hosted runner picks up within about 15 minutes, which happens often on macOS ARM64, so the run then dispatches a run that waits 30 minutes and reruns its failed jobs, up to 10 attempts. It doesn't when the quality checks or tests failed, because a rerun builds the same commit.

Upstream syncs rebase these patches onto upstream's main, so `check-nightly-release.cjs` also releases a main that diverged from the last nightly, instead of skipping it, and a stable release builds the latest nightly's commit even when main no longer contains it.
