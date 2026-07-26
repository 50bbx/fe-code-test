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
  // Apple's own Return glyph, U+21A9, pinned to text presentation with the
  // U+FE0E variation selector — without it the browser picks the emoji and
  // drops a blue square into the middle of a key cap.
  enter: "\u21A9\uFE0E",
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

const ARIA_KEYS: Record<string, string> = { shift: "Shift", alt: "Alt", enter: "Enter" };

/**
 * The `aria-keyshortcuts` value for a control. Both modifiers are listed because the handlers
 * accept either, and the visible key caps are hidden from the accessibility tree — this is what
 * announces the shortcut instead.
 */
export function ariaKeyShortcuts(keys: readonly string[]): string {
  const rest = keys
    .filter((key) => key !== "mod")
    .map((key) => ARIA_KEYS[key] ?? key.toUpperCase());
  return ["Meta", "Control"].map((modifier) => [modifier, ...rest].join("+")).join(" ");
}
