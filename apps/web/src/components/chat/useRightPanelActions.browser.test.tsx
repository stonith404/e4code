import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { act, render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import { useRightPanelActions } from "./useRightPanelActions";

vi.mock("../../state/use-atom-command", () => ({ useAtomCommand: () => vi.fn() }));

const threadRef = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("thread") };

function setup() {
  const previous = useRightPanelStore.getState();
  const preference = localStorage.getItem("t3code.reviewMaximized");
  useRightPanelStore.setState(useRightPanelStore.getInitialState());
  localStorage.removeItem("t3code.reviewMaximized");
  return {
    [Symbol.dispose]() {
      useRightPanelStore.setState(previous, true);
      if (preference === null) localStorage.removeItem("t3code.reviewMaximized");
      else localStorage.setItem("t3code.reviewMaximized", preference);
    },
  };
}

function Harness() {
  const actions = useRightPanelActions({
    activeThreadRef: threadRef,
    activeProject: null,
    activeRightPanelSurface: { id: "review", kind: "review" },
    activePreviewState: {
      snapshot: null,
      sessions: {},
      suppressedTabIds: new Set(),
      activeTabId: null,
      desktopOverlay: null,
      desktopByTabId: {},
      recentlySeenUrls: [],
      listLoaded: false,
      serverEpoch: null,
      serverRevision: 0,
    },
    deviceState: {
      hosts: [],
      hostStatus: "disabled",
      hostStatuses: {},
      devices: [],
      sessions: [],
      onboardingCompleted: false,
      agentAccessEnabled: false,
      hubBasePath: "/api/device-hub",
      revision: 0,
    },
    deviceStateLoaded: false,
    pullRequestPanelTarget: null,
    threadPanelPresentation: "inline",
    isServerThread: true,
    embedded: true,
    diffAvailable: true,
    browserAvailable: false,
    canOperatePreview: false,
    diffOpen: false,
    previewPanelOpen: false,
    rightPanelOpen: false,
    canMaximizeRightPanel: false,
    rightPanelMaximized: false,
    supportsPullRequests: false,
    pullRequestsSurfaceAvailable: false,
    gitCwd: null,
    activeProjectCwd: null,
    onDiffPanelOpen: undefined,
  });
  return <button onClick={actions.toggleRightPanelMaximizedStable}>Maximize</button>;
}

it("remembers Review maximization when the shortcut opens a closed panel", async () => {
  using _state = setup();
  useRightPanelStore.getState().open(threadRef, "review");
  useRightPanelStore.getState().close(threadRef);
  await using screen = await render(<Harness />, { router: false });
  await act(() => screen.container.querySelector("button")!.click());
  expect(useRightPanelStore.getState().pendingMaximizeThreadKey).not.toBeNull();
  expect(localStorage.getItem("t3code.reviewMaximized")).toBe("true");
});
