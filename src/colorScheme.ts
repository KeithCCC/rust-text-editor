export const COLOR_FIELDS = {
  background: ["--preview-bg", "Background", "背景"],
  text: ["--preview-text", "Text", "本文"],
  heading: ["--preview-heading", "Shared heading / table text", "見出し（共通）・表ヘッダー文字"],
  heading1: ["--preview-heading-1", "Heading 1 (H1)", "見出し1（H1）"],
  heading2: ["--preview-heading-2", "Heading 2 (H2)", "見出し2（H2）"],
  heading3: ["--preview-heading-3", "Heading 3 (H3)", "見出し3（H3）"],
  heading4: ["--preview-heading-4", "Heading 4 (H4)", "見出し4（H4）"],
  heading5: ["--preview-heading-5", "Heading 5 (H5)", "見出し5（H5）"],
  heading6: ["--preview-heading-6", "Heading 6 (H6)", "見出し6（H6）"],
  link: ["--preview-link", "Links", "リンク"],
  linkHover: ["--preview-link-hover", "Link hover", "リンク（ホバー）"],
  rule: ["--preview-rule", "Rules", "区切り線"],
  codeBackground: ["--preview-code-bg", "Code background", "コード背景"],
  codeText: ["--preview-code-text", "Code text", "コード文字"],
  codeBorder: ["--preview-code-border", "Code border", "コード枠線"],
  tableHeader: ["--preview-table-head", "Table header", "表ヘッダー"],
  tableBorder: ["--document-table-border", "Table border", "表の枠線"],
  quote: ["--document-quote", "Quotes", "引用"],
} as const;
export type ColorField = keyof typeof COLOR_FIELDS;
export type Palette = Record<ColorField, string>;
export type ColorScheme = { version: 1; name: string; light: Palette; dark: Palette };
export const COLOR_SCHEME_STORAGE_KEY = "koharu-color-scheme";
export const CUSTOM_COLOR_SCHEME_STORAGE_KEY = "koharu-custom-color-scheme";
export const HEADING_FIELDS = ["heading1", "heading2", "heading3", "heading4", "heading5", "heading6"] as const;

function headingColors(color: string) {
  return { heading1: color, heading2: color, heading3: color, heading4: color, heading5: color, heading6: color };
}

export function defaultColorScheme(): ColorScheme {
  return {
    version: 1, name: "Koharu",
    light: { ...headingColors("#202020"), background: "#ffffff", text: "#202020", heading: "#202020", link: "#0969b8", linkHover: "#064f8c", rule: "#d6d6d6", codeBackground: "#f2f2f2", codeText: "#303030", codeBorder: "#d6d6d6", tableHeader: "#f0f0f0", tableBorder: "#dedede", quote: "#555555" },
    dark: { ...headingColors("#f5f5f5"), background: "#202020", text: "#ededed", heading: "#f5f5f5", link: "#75bfff", linkHover: "#a6d7ff", rule: "#444444", codeBackground: "#292929", codeText: "#ededed", codeBorder: "#484848", tableHeader: "#2d2d2d", tableBorder: "#3d3d3d", quote: "#c4c4c4" },
  };
}

export function isSchemeColor(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim() || /[;{}]|url\(|var\(|!important|^(inherit|initial|unset|revert|currentcolor)$/i.test(value.trim())) return false;
  const style = document.createElement("span").style;
  style.color = value;
  return style.color !== "";
}

export function parseColorScheme(source: string): ColorScheme {
  const data = JSON.parse(source);
  if (!data || data.version !== 1 || typeof data.name !== "string" || data.name.length > 100) throw new Error("Invalid color scheme / カラースキームの形式が不正です");
  const result = defaultColorScheme();
  result.name = data.name;
  for (const theme of ["light", "dark"] as const) {
    for (const key of Object.keys(COLOR_FIELDS) as ColorField[]) {
      const stored = data[theme]?.[key];
      const color = stored === undefined && /^heading[1-6]$/.test(key) ? data[theme]?.heading : stored;
      if (!isSchemeColor(color)) throw new Error(`Invalid color: ${theme}.${key} / 色の値が不正です`);
      result[theme][key] = color.trim();
    }
  }
  return result;
}

export function colorSchemeStyle(scheme: ColorScheme, theme: "light" | "dark") {
  return Object.fromEntries((Object.keys(COLOR_FIELDS) as ColorField[]).map(key => [COLOR_FIELDS[key][0], scheme[theme][key]]));
}

// Import palette declarations only, never inject the supplied stylesheet into the app.
export function importColorSchemeCss(source: string, current: ColorScheme): ColorScheme {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const result = parseColorScheme(JSON.stringify(current));
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  if (!rules.length || css.replace(/([^{}]+)\{([^{}]*)\}/g, "").trim() || css.includes("@")) throw new Error("Use flat :root and [data-theme] rules / :root・[data-theme]のCSS変数を指定してください");
  let count = 0;
  const priorities: Record<"light" | "dark", Partial<Record<ColorField, number>>> = { light: {}, dark: {} };
  for (const [, selector, body] of rules) {
    const targets: { theme: "light" | "dark"; specificity: number }[] = [];
    for (const part of selector.split(",")) {
      if (part.trim() === ":root" || part.trim() === ".app-shell") targets.push({ theme: "light", specificity: 1 }, { theme: "dark", specificity: 1 });
      else if (/^(?:\.app-shell)?\[data-theme\s*=\s*["']?light["']?\]$/.test(part.trim())) targets.push({ theme: "light", specificity: part.trim().startsWith(".app-shell") ? 2 : 1 });
      else if (/^(?:\.app-shell)?\[data-theme\s*=\s*["']?dark["']?\]$/.test(part.trim())) targets.push({ theme: "dark", specificity: part.trim().startsWith(".app-shell") ? 2 : 1 });
    }
    if (!targets.length) continue;
    for (const declaration of body.split(";")) {
      const colon = declaration.indexOf(":");
      if (colon < 0) continue;
      const variable = declaration.slice(0, colon).trim();
      const key = (Object.keys(COLOR_FIELDS) as ColorField[]).find(key => COLOR_FIELDS[key][0] === variable)
        ?? (variable === "--quote" ? "quote" : variable === "--border" ? "tableBorder" : undefined);
      if (!key) continue;
      const color = declaration.slice(colon + 1).trim();
      if (!isSchemeColor(color)) throw new Error(`Invalid CSS color: ${variable} / CSSの色が不正です`);
      for (const { theme, specificity } of targets) {
        if (specificity >= (priorities[theme][key] ?? 0)) {
          result[theme][key] = color;
          priorities[theme][key] = specificity;
        }
      }
      count++;
    }
  }
  for (const theme of ["light", "dark"] as const) {
    if (priorities[theme].heading !== undefined) {
      for (const key of HEADING_FIELDS) {
        if (priorities[theme][key] === undefined) result[theme][key] = result[theme].heading;
      }
    }
  }
  if (!count) throw new Error("No palette variables found / 対応するカラースキーム変数がありません");
  return result;
}
