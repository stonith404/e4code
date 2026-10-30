import { describe, expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

import { ReviewGenerateGuideInput, ReviewGuide, ReviewGuideInput } from "./review.ts";

const decodeGuideInput = Schema.decodeUnknownSync(ReviewGuideInput);
const encodeGuideInput = Schema.encodeUnknownSync(ReviewGuideInput);
const decodeGenerateInput = Schema.decodeUnknownSync(ReviewGenerateGuideInput);
const encodeGenerateInput = Schema.encodeUnknownSync(ReviewGenerateGuideInput);

describe("local review guide refs", () => {
  it.each(["\u00a0feature\u3000", "refs/remotes/origin/\u3000base\u00a0"])(
    "preserves Unicode whitespace in base ref %j across RPC codecs",
    (baseRef) => {
      const input = { cwd: "/repo", sourceKind: "branch-range", baseRef };
      const decoded = decodeGuideInput(input);
      expect(decoded.baseRef).toBe(baseRef);
      expect(encodeGuideInput(decoded)).toEqual(input);

      const generation = { ...input, projectId: "project-1" };
      const decodedGeneration = decodeGenerateInput(generation);
      expect(decodedGeneration.baseRef).toBe(baseRef);
      expect(encodeGenerateInput(decodedGeneration)).toEqual(generation);
    },
  );
});

const guideCodec = Schema.fromJsonString(ReviewGuide);
const decodeGuide = Schema.decodeUnknownSync(guideCodec);
const encodeGuide = Schema.encodeUnknownSync(guideCodec);

describe("saved local review guide paths", () => {
  it("preserves leading, trailing and Unicode whitespace in grouped filenames", () => {
    const files = [" note.txt", "other.txt ", "\u00a0file\u3000", " "];
    const guide = decodeGuide(
      JSON.stringify({
        summary: "Files to review",
        groups: [{ title: "Changes", files }],
        diffHash: "hash-1",
        generatedAt: "2026-01-01T00:00:00.000Z",
        modelSelection: { instanceId: "codex", model: "gpt-5" },
      }),
    );
    expect(guide.groups[0]?.files).toEqual(files);
    expect(decodeGuide(encodeGuide(guide)).groups[0]?.files).toEqual(files);
  });
});
