import type { TimerMode } from "../db";
import { MODE_LABELS, useTimerStore } from "../store/timerStore";

const MODES: TimerMode[] = ["focus", "shortBreak", "longBreak"];

export function ModeSelector() {
  const mode = useTimerStore((s) => s.mode);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const setMode = useTimerStore((s) => s.setMode);

  return (
    <div
      role="tablist"
      aria-label="Timer mode"
      className="inline-flex items-center rounded-full border p-1 transition-colors duration-300"
      style={{
        backgroundColor: "var(--sw-surface)",
        borderColor: "var(--sw-border)",
      }}
    >
      {MODES.map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={commitmentActive}
            onClick={() => setMode(m)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium tracking-wide transition-all duration-200 ${
              commitmentActive ? "cursor-default" : "cursor-pointer"
            }`}
            style={
              active
                ? {
                    backgroundColor: "var(--sw-text)",
                    color: "var(--sw-bg)",
                  }
                : {
                    color: "var(--sw-muted)",
                  }
            }
          >
            {MODE_LABELS[m]}
          </button>
        );
      })}
    </div>
  );
}
