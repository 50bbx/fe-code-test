/**
 * One definition per shortcut, so what a button advertises cannot drift from what the keydown
 * handler actually listens for.
 *
 * `mod` is Cmd on Apple platforms and Ctrl everywhere else — which is what the handlers already
 * accept (`event.metaKey || event.ctrlKey`), so the label should say whichever one the reader can
 * actually press.
 */
export const SHORTCUTS = {
  publish: ["mod", "enter"],
  togglePreview: ["mod", "p"],
  undo: ["mod", "z"],
  redo: ["mod", "shift", "z"],
  addQuestion: ["mod", "shift", "a"],
  commandPalette: ["mod", "k"],
} as const satisfies Record<string, readonly string[]>;

const APPLE_KEYS: Record<string, string> = {
  mod: "⌘",
  shift: "⇧",
  alt: "⌥",
  // U+21B5, not U+21A9: the latter has an emoji presentation and renders as a
  // blue glyph in the middle of a key cap.
  enter: "↵",
};

const OTHER_KEYS: Record<string, string> = {
  mod: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  enter: "Enter",
};

export function formatShortcutKey(key: string, apple: boolean): string {
  return (apple ? APPLE_KEYS : OTHER_KEYS)[key] ?? key.toUpperCase();
}

/**
 * `navigator.platform` rather than the user agent: the UA string is routinely frozen or spoofed —
 * Playwright's own Chromium reports Windows on a Mac — whereas platform still reflects the keyboard
 * the reader is actually using. Deprecated, but this is the case it remains the right answer for.
 */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}
