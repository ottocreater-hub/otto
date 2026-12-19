import { describe, expect, it } from "vitest";
import { elapsedSeconds, stepStates } from "@/lib/scan/progress";

describe("stepStates", () => {
  it("marks earlier steps as done and the current one", () => {
    expect(stepStates("queued")).toEqual(["current", "todo", "todo", "todo"]);
    expect(stepStates("running")).toEqual(["done", "done", "current", "todo"]);
    expect(stepStates("analyzing")).toEqual(["done", "done", "done", "current"]);
  });
  it("shows everything as todo for a final status", () => {
    expect(stepStates("completed")).toEqual(["todo", "todo", "todo", "todo"]);
  });
});

describe("elapsedSeconds", () => {
  const now = Date.parse("2026-12-14T12:01:00Z");
  it("counts from started_at, falling back to created_at", () => {
    expect(
      elapsedSeconds(
        { started_at: "2026-12-14T12:00:00Z", created_at: "2026-12-14T11:59:00Z" },
        now,
      ),
    ).toBe(60);
    expect(elapsedSeconds({ started_at: null, created_at: "2026-12-14T11:59:00Z" }, now)).toBe(120);
  });
  it("never goes negative", () => {
    expect(elapsedSeconds({ started_at: "2026-12-14T12:05:00Z", created_at: "x" }, now)).toBe(0);
  });
});
