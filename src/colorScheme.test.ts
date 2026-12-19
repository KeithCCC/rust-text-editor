// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { defaultColorScheme, parseColorScheme, importColorSchemeCss, colorSchemeStyle } from "./colorScheme";
import { COLOR_SCHEME_PRESETS, colorPresetName } from "./colorSchemePresets";

describe("built-in color schemes", () => {
  it("provides distinct light and dark palettes that can be saved and loaded", () => {
    const presets = COLOR_SCHEME_PRESETS.map(({ scheme }) => scheme);
    expect(presets.length).toBeGreaterThanOrEqual(5);
    expect(new Set(presets.map(scheme => scheme.name)).size).toBe(presets.length);
    for (const theme of ["light", "dark"] as const) {
      const palettes = [defaultColorScheme(), ...presets].map(scheme => JSON.stringify(colorSchemeStyle(scheme, theme)));
      expect(new Set(palettes).size).toBe(palettes.length);
    }
    for (const preset of presets) {
      const loaded = parseColorScheme(JSON.stringify(preset));
      expect(loaded).toEqual(preset);
      expect(colorPresetName(loaded)).toBe(preset.name);
    }
  });

  it("recognizes a custom palette even if it keeps the preset name", () => {
    const { scheme } = COLOR_SCHEME_PRESETS[0];
    const edited = importColorSchemeCss('[data-theme="dark"] { --preview-heading-6: #123456; }', scheme);
    expect(colorPresetName(edited)).toBe("Custom");
    expect(colorPresetName({ ...scheme, name: "My colors" })).toBe("Custom");
    expect(colorPresetName(scheme)).toBe(scheme.name);
    expect(colorPresetName(null)).toBe("Default");
  });
});

describe("color scheme files", () => {
  it("round trips individual heading levels", () => {
    const scheme = defaultColorScheme();
    Object.assign(scheme.light, { heading1: "#123456", heading6: "#abcdef" });
    const loaded = parseColorScheme(JSON.stringify(scheme));
    expect(colorSchemeStyle(loaded, "light")["--preview-heading-1"]).toBe("#123456");
    expect(colorSchemeStyle(loaded, "light")["--preview-heading-6"]).toBe("#abcdef");
  });
  it("inherits the old heading color when reading existing JSON", () => {
    const scheme = defaultColorScheme();
    scheme.light.heading = "#123456";
    for (const palette of [scheme.light, scheme.dark]) {
      for (let level = 1; level <= 6; level++) delete (palette as Record<string, string>)[`heading${level}`];
    }
    const style = colorSchemeStyle(parseColorScheme(JSON.stringify(scheme)), "light");
    expect(style["--preview-heading-1"]).toBe("#123456");
    expect(style["--preview-heading-6"]).toBe("#123456");
  });
  it("imports shared heading colors with explicit level overrides", () => {
    const scheme = importColorSchemeCss(':root { --preview-heading: #123456; --preview-heading-2: #abcdef; }', defaultColorScheme());
    const style = colorSchemeStyle(scheme, "dark");
    expect(style["--preview-heading-1"]).toBe("#123456");
    expect(style["--preview-heading-2"]).toBe("#abcdef");
  });
  it("round trips both palettes through JSON", () => {
    const scheme = defaultColorScheme();
    scheme.light.background = "#fff0dc";
    scheme.dark.link = "#abcdef";
    expect(parseColorScheme(JSON.stringify(scheme))).toEqual(scheme);
    expect(colorSchemeStyle(scheme, "light")["--preview-bg"]).toBe("#fff0dc");
  });
  it("rejects invalid versions, missing colors and CSS payloads", () => {
    const scheme = defaultColorScheme();
    expect(() => parseColorScheme('{"version":2}')).toThrow();
    expect(() => parseColorScheme(JSON.stringify({ ...scheme, dark: {} }))).toThrow();
    expect(() => parseColorScheme(JSON.stringify({ ...scheme, light: { ...scheme.light, link: "url(https://example.com)" } }))).toThrow();
  });
  it("imports common CSS variables and theme specific overrides", () => {
    const scheme = importColorSchemeCss(':root { --preview-bg: #fff0dc; --preview-text: #123456; } .app-shell[data-theme="dark"] { --preview-bg: #112233; }', defaultColorScheme());
    expect(scheme.light.background).toBe("#fff0dc");
    expect(scheme.dark.background).toBe("#112233");
    expect(scheme.dark.text).toBe("#123456");
  });
  it("rejects unsupported CSS without silently resetting a palette", () => {
    expect(() => importColorSchemeCss('body { color: red; }', defaultColorScheme())).toThrow();
    expect(() => importColorSchemeCss(':root { --preview-bg: var(--missing); }', defaultColorScheme())).toThrow();
  });
  it("keeps theme selector specificity even when common declarations follow", () => {
    const scheme = importColorSchemeCss('.app-shell[data-theme="dark"] { --preview-bg: black; } .app-shell { --preview-bg: white; }', defaultColorScheme());
    expect(scheme.dark.background).toBe("black");
    expect(scheme.light.background).toBe("white");
  });
});
