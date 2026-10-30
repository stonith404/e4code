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
