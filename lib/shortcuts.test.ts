import { describe, expect, it } from "vitest";
import { formatShortcutKey, SHORTCUTS } from "./shortcuts";

describe("formatShortcutKey", () => {
  it("uses the Apple symbols on Apple platforms", () => {
    const keys = SHORTCUTS.redo.map((key) => formatShortcutKey(key, true));

    expect(keys).toEqual(["⌘", "⇧", "Z"]);
  });

  it("names the keys everywhere else", () => {
    const keys = SHORTCUTS.redo.map((key) => formatShortcutKey(key, false));

    expect(keys).toEqual(["Ctrl", "Shift", "Z"]);
  });

  it("maps Return to its symbol only on Apple platforms", () => {
    expect(formatShortcutKey("enter", true)).toBe("\u21A9\uFE0E");
    expect(formatShortcutKey("enter", false)).toBe("Enter");
  });

  it("upper-cases a plain letter key", () => {
    expect(formatShortcutKey("k", true)).toBe("K");
    expect(formatShortcutKey("k", false)).toBe("K");
  });
});
