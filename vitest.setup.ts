import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Every test starts from an empty store — the app's only persistence layer.
afterEach(() => {
  cleanup();
  localStorage.clear();
});
