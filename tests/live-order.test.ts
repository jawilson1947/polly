import { describe, expect, it } from "vitest";
import { isCurrentState } from "../lib/live-types";

describe("late updates", () => {
  const at = (version?: number, sessionId = 1) => ({ sessionId, version });
  it("ignores one that's older than what's on screen", () => expect(isCurrentState(at(5), at(4))).toBe(false));
  it("takes newer and repeated ones", () => {
    expect(isCurrentState(at(5), at(6))).toBe(true);
    expect(isCurrentState(at(5), at(5))).toBe(true);
  });
  it("takes the first one, another session's, and one without a version", () => {
    expect(isCurrentState(null, at(0))).toBe(true);
    expect(isCurrentState(at(9), at(1, 2))).toBe(true);
    expect(isCurrentState(at(9), at(undefined))).toBe(true);
  });
});
