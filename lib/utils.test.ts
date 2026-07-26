import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("joins conditional classes and drops falsy ones", () => {
    const enabled = false;
    expect(cn("a", enabled && "b", undefined, "c")).toBe("a c");
  });

  it("lets the later Tailwind class win over an earlier conflicting one", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
