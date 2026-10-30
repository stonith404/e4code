import { CheckpointRef, RunId } from "@t3tools/contracts/baseSchemas";
import type { VcsStatusResult } from "@t3tools/contracts/git";
import type { ThreadCheckpointSummary } from "@t3tools/client-runtime/state/thread-checkpoints";
import { resolveAutoFeatureBranchName } from "@t3tools/shared/git";
import { assert, describe, it } from "vite-plus/test";
import {
  buildMenuItems,
  requiresDefaultBranchConfirmation,
  resolveChangesTotals,
  resolveChangesRowStat,
  resolveLiveThreadBranchUpdate,
  resolveQuickAction,
  getMenuActionDisabledReason,
} from "./GitActionsControl.logic";

function status(overrides: Partial<VcsStatusResult> = {}): VcsStatusResult {
  return {
    isRepo: true,
    hasPrimaryRemote: true,
    isDefaultRef: false,
    refName: "feature/test",
    hasWorkingTreeChanges: false,
    workingTree: {
      files: [],
      insertions: 0,
      deletions: 0,
    },
    hasUpstream: true,
    aheadCount: 0,
    behindCount: 0,
    pr: null,
    ...overrides,
  };
}

function pushDisabledReason(gitStatus: VcsStatusResult): string | null {
  const item = buildMenuItems(gitStatus, false).find((menuItem) => menuItem.id === "push");
  assert.isDefined(item);
  return getMenuActionDisabledReason({ item, gitStatus, isBusy: false, hasPrimaryRemote: true });
}

describe("when: ref is clean, ahead, and has an open PR", () => {
  it("resolveQuickAction prefers push", () => {
    const quick = resolveQuickAction(
      status({
        aheadCount: 3,
        pr: {
          number: 13,
          title: "Open PR",
          url: "https://example.com/pr/13",
          baseRef: "main",
          headRef: "feature/test",
          state: "open",
        },
      }),
      false,
    );
    assert.deepInclude(quick, { kind: "run_action", action: "push", label: "Push" });
  });
});

describe("when: ref is clean, up to date, and has no open PR", () => {
  it("enables create PR when synced with upstream but ahead of default, even with local changes", () => {
    const syncedFeature = status({
      aheadCount: 0,
      behindCount: 0,
      aheadOfDefaultCount: 1,
      pr: null,
    });

    const quick = resolveQuickAction(syncedFeature, false);
    assert.deepInclude(quick, {
      label: "Create PR",
      disabled: false,
      kind: "run_action",
      action: "create_pr",
    });

    const items = buildMenuItems(syncedFeature, false);
    assert.equal(items.find((item) => item.id === "pr")?.disabled, false);

    const dirtyFeature = { ...syncedFeature, hasWorkingTreeChanges: true };
    assert.equal(
      buildMenuItems(dirtyFeature, false).find((item) => item.id === "pr")?.disabled,
      false,
    );
    assert.equal(pushDisabledReason(dirtyFeature), "No local commits to push.");
  });
});

describe("when: on default ref without open PR", () => {
  it("resolveQuickAction returns commit and push when local changes exist", () => {
    const quick = resolveQuickAction(
      status({ refName: "main", hasWorkingTreeChanges: true }),
      false,
      true,
    );
    assert.deepInclude(quick, {
      kind: "run_action",
      action: "commit_push",
      label: "Commit & push",
      disabled: false,
    });
  });
});

describe("when: local changes are behind upstream", () => {
  it("keeps the commit action available without pushing, with or without an open PR", () => {
    const behind = status({ hasWorkingTreeChanges: true, behindCount: 2 });
    const commit = {
      label: "Commit",
      disabled: false,
      kind: "run_action",
      action: "commit",
    } as const;
    assert.deepEqual(resolveQuickAction(behind, false), commit);
    assert.equal(
      pushDisabledReason({ ...behind, aheadCount: 1 }),
      "Branch is behind upstream. Pull/rebase before pushing.",
    );
    assert.deepEqual(
      resolveQuickAction(
        {
          ...behind,
          pr: {
            number: 13,
            title: "Open PR",
            url: "https://example.com/pr/13",
            baseRef: "main",
            headRef: "feature/test",
            state: "open",
          },
        },
        false,
      ),
      commit,
    );
  });
});

describe("when: ref has no upstream configured", () => {
  it("resolveQuickAction runs push and create PR when no upstream and commits are ahead", () => {
    const quick = resolveQuickAction(
      status({
        hasUpstream: false,
        aheadCount: 2,
        pr: null,
      }),
      false,
    );
    assert.deepInclude(quick, {
      kind: "run_action",
      action: "create_pr",
      label: "Push & create PR",
      disabled: false,
    });
  });

  it("resolveQuickAction publishes when no origin remote exists", () => {
    const quick = resolveQuickAction(
      status({
        hasUpstream: false,
        aheadCount: 2,
        pr: null,
      }),
      false,
      false,
      false,
    );
    assert.deepEqual(quick, {
      kind: "open_publish",
      label: "Publish repository",
      disabled: false,
    });
  });

  it("avoids push and PR actions when tracking a local branch with no remote", () => {
    const localTracking = status({ hasPrimaryRemote: false, hasUpstream: true, aheadCount: 1 });
    assert.deepEqual(
      buildMenuItems(localTracking, false, false).map((item) => item.id),
      ["commit"],
    );
    assert.deepEqual(
      resolveQuickAction({ ...localTracking, hasWorkingTreeChanges: true }, false, false, false),
      { kind: "run_action", action: "commit", label: "Commit", disabled: false },
    );
    const publish = { kind: "open_publish", label: "Publish repository", disabled: false };
    assert.deepEqual(resolveQuickAction(localTracking, false, false, false), publish);
    assert.deepEqual(
      resolveQuickAction(
        { ...localTracking, aheadCount: 0, aheadOfDefaultCount: 1 },
        false,
        false,
        false,
      ),
      publish,
    );
  });
});

describe("requiresDefaultBranchConfirmation", () => {
  it("requires confirmation for push actions on default ref", () => {
    assert.isFalse(requiresDefaultBranchConfirmation("commit", true));
    assert.isTrue(requiresDefaultBranchConfirmation("push", true));
    assert.isTrue(requiresDefaultBranchConfirmation("create_pr", true));
    assert.isTrue(requiresDefaultBranchConfirmation("commit_push", true));
    assert.isTrue(requiresDefaultBranchConfirmation("commit_push_pr", true));
    assert.isFalse(requiresDefaultBranchConfirmation("commit_push", false));
    assert.isFalse(requiresDefaultBranchConfirmation("push", false));
  });
});

describe("resolveLiveThreadBranchUpdate", () => {
  it("returns a branch update when live git status differs from stored thread metadata", () => {
    const update = resolveLiveThreadBranchUpdate({
      threadBranch: "feature/old-ref",
      gitStatus: status({ refName: "effect-atom" }),
    });

    assert.deepEqual(update, {
      branch: "effect-atom",
    });
  });
});

describe("resolveAutoFeatureBranchName", () => {
  it("increments suffix when the preferred ref name already exists", () => {
    const ref = resolveAutoFeatureBranchName(
      ["main", "feature/fix-toast-copy", "feature/fix-toast-copy-2"],
      "fix toast copy",
    );
    assert.equal(ref, "feature/fix-toast-copy-3");
  });
});

describe("resolveChangesTotals", () => {
  it("omits the file breakdown when workingTree.files are omitted and no branch preview is cached", () => {
    assert.deepEqual(
      resolveChangesTotals(
        status({
          workingTree: {
            files: [],
            filesOmitted: true,
            fileCount: 3,
            insertions: 7,
            deletions: 2,
          },
        }),
      ),
      { insertions: 7, deletions: 2, baseRef: null, breakdown: null },
    );
  });
});

describe("resolveChangesRowStat", () => {
  const gitStatus = status({
    workingTree: { files: [], insertions: 3, deletions: 1 },
    branchChanges: { baseRef: "main", insertions: 40, deletions: 9 },
  });
  const turn = (count: number, additions: number): ThreadCheckpointSummary => ({
    runId: RunId.make(`run-${count}`),
    checkpointTurnCount: count,
    checkpointRef: CheckpointRef.make(`refs/t3/checkpoints/${count}`),
    status: "ready",
    files: [{ path: "a.ts", kind: "modified", additions, deletions: 2 }],
    assistantMessageId: null,
    completedAt: `2026-10-30T10:0${count}:00.000Z`,
  });
  const turns = [turn(1, 5), turn(2, 7)];
  const selectTurn = (runId: string) =>
    ({ kind: "turn", turnId: RunId.make(runId), filePath: null, revealRequestId: 1 }) as const;

  it("keeps upstream dirty-tree fallback for branch and unsupported scopes", () => {
    const dirty = status({
      branchChanges: { baseRef: "main", insertions: 0, deletions: 0 },
      workingTree: { files: [], insertions: 5, deletions: 1 },
    });
    for (const selection of [
      { kind: "branch", baseRef: null },
      { kind: "commit", sha: "abc1234", baseRef: null },
    ] as const) {
      assert.deepEqual(resolveChangesRowStat(selection, dirty, []), {
        kind: "branch",
        label: "Changes",
        insertions: 5,
        deletions: 1,
      });
    }
  });

  it("uses complete root totals when the checkpoint files are only a prefix", () => {
    const partial = { ...turn(2, 7), filesTotal: { count: 10, additions: 80, deletions: 12 } };
    assert.deepEqual(resolveChangesRowStat(selectTurn("run-2"), gitStatus, [partial]), {
      kind: "turn",
      label: "Latest turn",
      insertions: 80,
      deletions: 12,
    });
  });

  it("counts the selected turn and labels it by recency", () => {
    assert.deepEqual(resolveChangesRowStat(selectTurn("run-2"), gitStatus, turns), {
      kind: "turn",
      label: "Latest turn",
      insertions: 7,
      deletions: 2,
    });
    assert.deepEqual(resolveChangesRowStat(selectTurn("run-1"), gitStatus, turns), {
      kind: "turn",
      label: "Turn 1",
      insertions: 5,
      deletions: 2,
    });
    assert.equal(resolveChangesRowStat(selectTurn("gone"), gitStatus, turns).label, "Latest turn");
  });

  it("counts the newest turn for the latest-turn scope, falling back to Changes without turns", () => {
    const latest = { kind: "latest-turn" } as const;
    assert.deepEqual(resolveChangesRowStat(latest, gitStatus, turns), {
      kind: "turn",
      label: "Latest turn",
      insertions: 7,
      deletions: 2,
    });
    assert.deepEqual(resolveChangesRowStat(latest, gitStatus, []), {
      kind: "branch",
      label: "Changes",
      insertions: 40,
      deletions: 9,
    });
  });

  it("falls back to branch Changes for scopes the status cannot total", () => {
    assert.deepEqual(
      resolveChangesRowStat({ kind: "commit", sha: "abc1234", baseRef: null }, gitStatus, turns),
      {
        kind: "branch",
        label: "Changes",
        insertions: 40,
        deletions: 9,
      },
    );
    assert.deepEqual(resolveChangesRowStat(selectTurn("run-1"), gitStatus, []), {
      kind: "branch",
      label: "Changes",
      insertions: 40,
      deletions: 9,
    });
  });
});

it("uses the branch preview only for the Changes-row fallback, not Uncommitted or turns", () => {
  const gitStatus = status({
    workingTree: { files: [], insertions: 3, deletions: 1 },
    branchChanges: { baseRef: "main", insertions: 40, deletions: 9 },
  });
  const source = {
    id: "branch-range",
    kind: "branch-range",
    title: "Changes vs release",
    baseRef: "release",
    headRef: "feature/test",
    diff: "",
    diffHash: "hash",
    truncated: false,
    files: [{ path: "a.ts", previousPath: null, additions: 6, deletions: 2 }],
  } as const;
  const turns: ThreadCheckpointSummary[] = [
    {
      runId: RunId.make("run-1"),
      checkpointTurnCount: 1,
      checkpointRef: CheckpointRef.make("refs/t3/checkpoints/1"),
      status: "ready",
      files: [{ path: "a.ts", kind: "modified", additions: 7, deletions: 4 }],
      assistantMessageId: null,
      completedAt: "2026-11-12T00:00:00.000Z",
    },
  ];
  assert.deepEqual(resolveChangesRowStat({ kind: "unstaged" }, gitStatus, turns, source), {
    kind: "unstaged",
    label: "Uncommitted",
    insertions: 3,
    deletions: 1,
  });
  assert.deepEqual(
    resolveChangesRowStat(
      { kind: "turn", turnId: RunId.make("run-1"), filePath: null, revealRequestId: 1 },
      gitStatus,
      turns,
      source,
    ),
    { kind: "turn", label: "Latest turn", insertions: 7, deletions: 4 },
  );
  for (const selection of [
    { kind: "branch", baseRef: null },
    { kind: "commit", sha: "abc1234", baseRef: null },
  ] as const) {
    assert.deepEqual(resolveChangesRowStat(selection, gitStatus, turns, source), {
      kind: "branch",
      label: "Changes",
      insertions: 6,
      deletions: 2,
    });
    assert.deepEqual(resolveChangesRowStat(selection, gitStatus, turns, { ...source, files: [] }), {
      kind: "branch",
      label: "Changes",
      insertions: 0,
      deletions: 0,
    });
  }
});

it("keeps the Changes-row scope identity when its label is translated", () => {
  const translate = (() => "Änderungen") as NonNullable<
    Parameters<typeof resolveChangesRowStat>[4]
  >;
  const row = resolveChangesRowStat({ kind: "branch", baseRef: null }, null, [], null, translate);
  assert.equal(row.kind, "branch");
  assert.equal(row.label, "Änderungen");
});
