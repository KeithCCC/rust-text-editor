import type { ViewMode } from "../viewMode";

type ViewModeSwitcherProps = {
  mode: ViewMode;
  labels: Record<ViewMode, string>;
  onChange: (mode: ViewMode) => void;
};

const MODES: ViewMode[] = ["edit", "split", "preview"];

export function ViewModeSwitcher({ mode, labels, onChange }: ViewModeSwitcherProps) {
  return (
    <div className="view-mode-switcher" role="group" aria-label="View mode" data-mode={mode}>
      {MODES.map((candidate) => (
        <button
          key={candidate}
          type="button"
          aria-label={labels[candidate]}
          aria-pressed={mode === candidate}
          title={labels[candidate]}
          onClick={() => onChange(candidate)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"
            fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round">
            {candidate === "split" ? <><rect x="1.5" y="2" width="13" height="12" rx="1.5"/><path d="M8 2v12"/></>
              : candidate === "edit" ? <path d="M2 14l1-4 8-8 3 3-8 8-4 1Zm7-10 3 3"/>
              : <><path d="M1 8Q8-3 15 8Q8 19 1 8Z"/><circle cx="8" cy="8" r="2.3"/></>}
          </svg>
          <span>{labels[candidate]}</span>
        </button>
      ))}
    </div>
  );
}
