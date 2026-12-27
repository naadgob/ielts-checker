import { expect, it } from "vitest";
import { nextTheme } from "./index";

it("changes to the other theme, and follows the device again when that is the device's own", () => {
  expect(nextTheme(false, false)).toBe("dark");
  expect(nextTheme(true, false)).toBe("auto");
  expect(nextTheme(true, true)).toBe("light");
  expect(nextTheme(false, true)).toBe("auto");
});
