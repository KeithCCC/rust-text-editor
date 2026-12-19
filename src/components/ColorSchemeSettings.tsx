import { useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "../tauri";
import { isTauriRuntime } from "../tauriRuntime";
import { COLOR_FIELDS, HEADING_FIELDS, defaultColorScheme, importColorSchemeCss, isSchemeColor, parseColorScheme, type ColorField, type ColorScheme } from "../colorScheme";
import { COLOR_SCHEME_PRESETS, colorPresetName } from "../colorSchemePresets";

function ColorInput({ label, color, onChange }: { label: string; color: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(color);
  useEffect(() => setDraft(color), [color]);
  const valid = isSchemeColor(draft);
  return <div className="scheme-color-row">
    <label><span>{label}</span><input aria-label={label} value={draft} aria-invalid={!valid} onChange={event => {
      const value = event.target.value;
      setDraft(value);
      if (isSchemeColor(value)) onChange(value);
    }} onBlur={() => { if (!valid) setDraft(color); }} /></label>
    <input type="color" aria-label={`${label} picker`} value={/^#[\da-f]{6}$/i.test(color) ? color : "#000000"} onChange={event => onChange(event.target.value)} />
  </div>;
}

export function ColorSchemeSettings({ language, scheme, customScheme, onChange, activeTheme: theme, onThemeChange }: {
  language: "en" | "ja"; scheme: ColorScheme | null; onChange: (scheme: ColorScheme | null) => void;
  customScheme?: ColorScheme | null;
  activeTheme: "light" | "dark"; onThemeChange: (theme: "light" | "dark") => void;
}) {
  const ja = language === "ja";
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const importKind = useRef<"json" | "css">("json");
  const current = scheme ?? defaultColorScheme();
  const presetName = colorPresetName(scheme);
  const custom = presetName === "Custom" ? scheme : customScheme;
  const selectPreset = (name: string) => {
    setStatus("");
    if (name === "Default") {
      onChange(null);
    } else if (name === "Custom") {
      if (custom) onChange(custom);
    } else {
      const preset = COLOR_SCHEME_PRESETS.find(item => item.scheme.name === name);
      if (preset) onChange(structuredClone(preset.scheme));
    }
  };
  const apply = (source: string, kind: "json" | "css") => {
    onChange(kind === "json" ? parseColorScheme(source) : importColorSchemeCss(source, current));
    setStatus(ja ? "カラースキームを読み込みました" : "Color scheme loaded");
  };
  const run = async (operation: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setStatus("");
    try { await operation(); }
    catch (error) { setStatus(`${ja ? "処理に失敗しました" : "Operation failed"}: ${error instanceof Error ? error.message : String(error)}`); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const load = (kind: "json" | "css") => {
    if (!isTauriRuntime()) {
      importKind.current = kind;
      if (fileInput.current) { fileInput.current.accept = `.${kind}`; fileInput.current.value = ""; fileInput.current.click(); }
      return;
    }
    void run(async () => {
      const path = await open({ multiple: false, filters: [{ name: kind.toUpperCase(), extensions: [kind] }] });
      if (typeof path === "string") apply((await readTextFile(path)).content, kind);
    });
  };
  const saveScheme = () => void run(async () => {
    const content = `${JSON.stringify(current, null, 2)}\n`;
    if (isTauriRuntime()) {
      const path = await save({ defaultPath: "koharu-color-scheme.json", filters: [{ name: "JSON", extensions: ["json"] }] });
      if (!path) return;
      await writeTextFile(path, content);
    } else {
      const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url; link.download = "koharu-color-scheme.json"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setStatus(ja ? "カラースキームを保存しました" : "Color scheme saved");
  });
  return <fieldset className="color-scheme-settings">
    <legend>{ja ? "カラースキーム（編集・プレビュー共通）" : "Color scheme (editor and preview)"}</legend>
    <label>
      <span>{ja ? "プリセット" : "Preset"}</span>
      <select name="color-preset" value={presetName} disabled={busy} onChange={event => selectPreset(event.target.value)}>
        <option value="Default">Default</option>
        {COLOR_SCHEME_PRESETS.map(({ ja: japaneseName, scheme: preset }) => (
          <option key={preset.name} value={preset.name}>{ja ? japaneseName : preset.name}</option>
        ))}
        {custom && <option value="Custom">{ja ? "カスタム" : "Custom"}</option>}
      </select>
    </label>
    <label><span>{ja ? "名前" : "Name"}</span><input maxLength={100} value={current.name} onChange={event => onChange({ ...current, name: event.target.value })} /></label>
    <label><span>{ja ? "編集する配色" : "Palette to edit"}</span><select name="color-palette" value={theme} onChange={event => onThemeChange(event.target.value as "light" | "dark")}>
      <option value="light">{ja ? "ライト" : "Light"}</option><option value="dark">{ja ? "ダーク" : "Dark"}</option>
    </select></label>
    <p>{ja ? "現在表示中の配色を編集します。ライト／ダークを選ぶと画面のテーマも切り替わり、変更が即時反映されます。OSに合わせるには「表示 → システムテーマ」を選んでください。" : "Edit the displayed palette. Selecting Light or Dark also switches the app theme so changes are visible immediately. Choose View > System Theme to follow the OS."}</p>
    <div className="scheme-color-grid">{(Object.keys(COLOR_FIELDS) as ColorField[]).map(key => <ColorInput key={`${theme}-${key}`} label={COLOR_FIELDS[key][ja ? 2 : 1]} color={current[theme][key]} onChange={value => {
      const palette = { ...current[theme], [key]: value };
      if (key === "heading") for (const heading of HEADING_FIELDS) palette[heading] = value;
      onChange({ ...current, [theme]: palette });
    }} />)}</div>
    <div className="scheme-actions">
      <button type="button" disabled={busy} onClick={saveScheme}>{ja ? "JSONを保存..." : "Save JSON..."}</button>
      <button type="button" disabled={busy} onClick={() => load("json")}>{ja ? "JSONを読み込む..." : "Load JSON..."}</button>
      <button type="button" disabled={busy} onClick={() => load("css")}>{ja ? "CSSを読み込む..." : "Import CSS..."}</button>
    </div>
    <input ref={fileInput} type="file" hidden onChange={event => {
      const file = event.target.files?.[0];
      if (file) void run(async () => apply(await file.text(), importKind.current));
    }} />
    <p role="status" aria-live="polite">{status}</p>
  </fieldset>;
}
