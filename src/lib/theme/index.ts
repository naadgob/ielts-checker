/** The theme of the device or the one chosen here. It is kept by this browser only, apart from the student's work. */
export type Theme = "auto" | "light" | "dark";

export const themeKey = "idea-to-essay:theme";
export const themeEvent = "idea-to-essay:theme";
/** The colour of the browser bar: the cover of the book. */
export const barColours = { light: "#FFDD33", dark: "#14171C" };

/**
 * Runs in the head before the first paint, so the page never flashes in the wrong theme.
 * A forced theme also needs its own theme-color: the browser takes the first one that fits.
 */
export const themeScript = `(function () {
  var key = "${themeKey}", colours = ${JSON.stringify(barColours)}, meta;
  function apply(theme) {
    var root = document.documentElement;
    if (theme !== "light" && theme !== "dark") {
      root.removeAttribute("data-theme");
      if (meta) meta.remove();
      return;
    }
    root.setAttribute("data-theme", theme);
    if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; }
    // Lower case on purpose: React must not take this tag for one of its own, which are upper case.
    meta.content = colours[theme].toLowerCase();
    document.head.prepend(meta);
  }
  function stored() { try { return localStorage.getItem(key); } catch (error) { return null; } }
  apply(stored());
  addEventListener("storage", function (event) { if (event.key === key || event.key === null) apply(stored()); });
  addEventListener("${themeEvent}", function (event) { apply(event.detail); });
})();`;

/** The other theme. When the device itself has it, the site follows the device again. */
export function nextTheme(dark: boolean, deviceDark: boolean): Theme {
  if (dark !== deviceDark) return "auto";
  return dark ? "light" : "dark";
}

export function chooseTheme(theme: Theme) {
  try {
    if (theme === "auto") localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, theme);
  } catch {
    // Storage is blocked: the choice still holds until the page is left.
  }
  window.dispatchEvent(new CustomEvent(themeEvent, { detail: theme }));
}
