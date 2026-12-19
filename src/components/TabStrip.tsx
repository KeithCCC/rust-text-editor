import { useLayoutEffect, useRef } from "react";
import type { Tab } from "../tabs";

type Props = {
  tabs: Tab[];
  active: Tab;
  file: string | null;
  dirty: boolean;
  disabled: boolean;
  label: (tab: Tab) => string;
  language: string;
  newLabel: string;
  closeLabel: string;
  onNew: () => void;
  onSelect: (tab: Tab) => void;
  onClose: (tab: Tab) => void;
};

export function TabStrip({ tabs, active, file, dirty, disabled, language, label,
  newLabel, closeLabel, onNew, onSelect, onClose }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const multiple = tabs.length > 1;
  const listLabel = language === "ja" ? "タブ一覧" : "Open tabs";
  useLayoutEffect(() => {
    const element = rail.current;
    if (!element) return;
    const reveal = () => element.querySelector(".selected-tab")?.scrollIntoView?.({
      block: "nearest", inline: "nearest",
    });
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, tabs.length]);
  const isDirty = (tab: Tab) => tab === active ? dirty : tab.modified;
  const title = (tab: Tab) => (tab === active ? file : tab.currentFile) || label(tab);
  return (
    <div className="tab-strip" role="group" aria-label={listLabel}>
      {multiple && <div className="tab-rail" ref={rail} onWheel={e => {
        if (!e.ctrlKey && e.deltaY) e.currentTarget.scrollLeft += e.deltaY;
      }}>
        {tabs.map(tab => (
          <div key={tab.id} className={tab === active ? "doc-tab selected-tab" : "doc-tab"}
            onAuxClick={e => { if (e.button === 1 && !disabled) onClose(tab); }}>
            <button type="button" className="tab-name" aria-pressed={tab === active}
              title={title(tab)} disabled={disabled} onClick={() => onSelect(tab)}>
              {isDirty(tab) && <span className="tab-dirty">● </span>}{label(tab)}
            </button>
            <button type="button" className="tab-close" title={closeLabel}
              aria-label={closeLabel + " " + label(tab)} onClick={() => onClose(tab)}
              disabled={disabled}>×</button>
          </div>
        ))}
      </div>}
      <button type="button" className="tab-add" aria-label={newLabel} title={newLabel + " (Ctrl+T)"}
        onClick={onNew} disabled={disabled}>+</button>
      {multiple && <label className="tab-picker" title={listLabel}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
          <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6"/>
        </svg>
        <select aria-label={listLabel} value={active.id} disabled={disabled}
          onChange={e => {
            const tab = tabs.find(t => t.id === e.target.value);
            if (tab) onSelect(tab);
          }}>
          {tabs.map((tab, i) => <option value={tab.id} key={tab.id}>
            {i + 1}. {isDirty(tab) ? "● " : ""}{title(tab)}
          </option>)}
        </select>
      </label>}
    </div>
  );
}
