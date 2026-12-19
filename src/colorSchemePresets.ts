import { COLOR_FIELDS, type ColorField, type ColorScheme, type Palette } from "./colorScheme";

// Keep localized labels out of saved schemes so they work in either UI language.
function preset(name: string, ja: string, light: Palette, dark: Palette) {
  const scheme: ColorScheme = { version: 1, name, light, dark };
  return { ja, scheme };
}

export const COLOR_SCHEME_PRESETS = [
  preset("Sakura", "桜（ピンク）", {
    background: "#fff7f9", text: "#412b36", heading: "#79294d",
    heading1: "#982953", heading2: "#803268", heading3: "#733c78",
    heading4: "#894450", heading5: "#704562", heading6: "#654656",
    link: "#9b285d", linkHover: "#64123e", rule: "#e4bdcc", quote: "#794c60",
    codeBackground: "#f8e8ee", codeText: "#6d254a", codeBorder: "#e8bdcd",
    tableHeader: "#f6dfe8", tableBorder: "#dbb4c2",
  }, {
    background: "#261b23", text: "#f8e6ef", heading: "#ffd6e5",
    heading1: "#ffa6c6", heading2: "#efb0e0", heading3: "#d6b8fd",
    heading4: "#ffb9b5", heading5: "#ebbdcf", heading6: "#d9b8ca",
    link: "#ff9fc5", linkHover: "#ffd2e5", rule: "#644052", quote: "#d6afc2",
    codeBackground: "#382531", codeText: "#ffc5d9", codeBorder: "#654056",
    tableHeader: "#422939", tableBorder: "#604151",
  }),
  preset("Bamboo", "若竹（グリーン）", {
    background: "#f4faf3", text: "#233a2c", heading: "#164c38",
    heading1: "#116042", heading2: "#356327", heading3: "#12635a",
    heading4: "#506219", heading5: "#2c594b", heading6: "#455e48",
    link: "#006860", linkHover: "#004437", rule: "#b4cebc", quote: "#46654f",
    codeBackground: "#e4f0e6", codeText: "#174b36", codeBorder: "#bad2c1",
    tableHeader: "#daeede", tableBorder: "#adc9b6",
  }, {
    background: "#13241d", text: "#e1f1e7", heading: "#c9f5d6",
    heading1: "#93e8b6", heading2: "#c0e88e", heading3: "#84e1d0",
    heading4: "#d5de8b", heading5: "#a2d8be", heading6: "#b4cbb9",
    link: "#7de3d4", linkHover: "#bffdf1", rule: "#3f6451", quote: "#afccb9",
    codeBackground: "#20372c", codeText: "#bdecca", codeBorder: "#406753",
    tableHeader: "#274132", tableBorder: "#41624e",
  }),
  preset("Lapis", "瑠璃（ブルー）", {
    background: "#f4f8ff", text: "#213550", heading: "#183d76",
    heading1: "#18479c", heading2: "#075b88", heading3: "#354b98",
    heading4: "#14627a", heading5: "#3c527e", heading6: "#47607d",
    link: "#005bb5", linkHover: "#003e83", rule: "#b5cbe7", quote: "#49617f",
    codeBackground: "#e7effa", codeText: "#143f73", codeBorder: "#b9cde6",
    tableHeader: "#deeafb", tableBorder: "#aec5e1",
  }, {
    background: "#101d31", text: "#e1edff", heading: "#c7dfff",
    heading1: "#94bdff", heading2: "#77dbff", heading3: "#b3bbff",
    heading4: "#8bd4e5", heading5: "#abc6ee", heading6: "#afc1dc",
    link: "#7fcaff", linkHover: "#c1e8ff", rule: "#36537a", quote: "#a8c2e5",
    codeBackground: "#1a2b46", codeText: "#b4d9ff", codeBorder: "#37547a",
    tableHeader: "#213656", tableBorder: "#395576",
  }),
  preset("Amber", "琥珀（セピア）", {
    background: "#fff8e8", text: "#403327", heading: "#654019",
    heading1: "#874110", heading2: "#945323", heading3: "#735313",
    heading4: "#7e4535", heading5: "#625022", heading6: "#69533f",
    link: "#8e400c", linkHover: "#622c09", rule: "#ddc49b", quote: "#765c40",
    codeBackground: "#f6ead1", codeText: "#69360f", codeBorder: "#dec197",
    tableHeader: "#f3e3c4", tableBorder: "#d5ba90",
  }, {
    background: "#282118", text: "#f6ead4", heading: "#ffe1af",
    heading1: "#ffce77", heading2: "#ffaf75", heading3: "#ecd88c",
    heading4: "#f7af94", heading5: "#d7c493", heading6: "#d5bfa4",
    link: "#ffc479", linkHover: "#ffe2ac", rule: "#6b5338", quote: "#d4bd9d",
    codeBackground: "#392e22", codeText: "#ffda99", codeBorder: "#72573b",
    tableHeader: "#443422", tableBorder: "#665038",
  }),
  preset("Wisteria", "藤（パープル）", {
    background: "#faf7ff", text: "#322942", heading: "#503279",
    heading1: "#63399b", heading2: "#4f46a0", heading3: "#863d86",
    heading4: "#57458b", heading5: "#6a4779", heading6: "#605375",
    link: "#5c3bb0", linkHover: "#391c83", rule: "#ccbee7", quote: "#68567f",
    codeBackground: "#f0e9fa", codeText: "#573080", codeBorder: "#d3c3e9",
    tableHeader: "#eae1f8", tableBorder: "#c9b9e0",
  }, {
    background: "#211b30", text: "#eee8fc", heading: "#e4d5ff",
    heading1: "#d2acff", heading2: "#aeb8ff", heading3: "#f4b2e2",
    heading4: "#c9bcf8", heading5: "#d8b5e9", heading6: "#c4b7d6",
    link: "#bea6ff", linkHover: "#e5d4ff", rule: "#58466e", quote: "#c6b2dc",
    codeBackground: "#302641", codeText: "#ddc5ff", codeBorder: "#5d4b78",
    tableHeader: "#3c2e52", tableBorder: "#59476f",
  }),
  preset("Aurora", "オーロラ（多色）", {
    background: "#f8fbfc", text: "#1c2939", heading: "#26334c",
    heading1: "#855000", heading2: "#164ebf", heading3: "#006950",
    heading4: "#a32d63", heading5: "#6938aa", heading6: "#00617c",
    link: "#005bbb", linkHover: "#063a81", rule: "#b9cdd5", quote: "#446270",
    codeBackground: "#e7f0f3", codeText: "#79411b", codeBorder: "#b2cbd3",
    tableHeader: "#daeaf1", tableBorder: "#b2c6d3",
  }, {
    background: "#14181f", text: "#f1f6ff", heading: "#f1f6ff",
    heading1: "#fff169", heading2: "#74adff", heading3: "#68edb0",
    heading4: "#ff96c2", heading5: "#c6a3ff", heading6: "#76e4ff",
    link: "#70ceff", linkHover: "#baf3ff", rule: "#445568", quote: "#b2c6dc",
    codeBackground: "#222d38", codeText: "#ffce8c", codeBorder: "#49596d",
    tableHeader: "#263548", tableBorder: "#465973",
  }),
];

const fields = Object.keys(COLOR_FIELDS) as ColorField[];

export function colorPresetName(scheme: ColorScheme | null): string {
  if (!scheme) return "Default";
  const match = COLOR_SCHEME_PRESETS.find(({ scheme: preset }) =>
    scheme.name === preset.name && fields.every(key =>
      scheme.light[key] === preset.light[key] && scheme.dark[key] === preset.dark[key]
    )
  );
  return match ? match.scheme.name : "Custom";
}
