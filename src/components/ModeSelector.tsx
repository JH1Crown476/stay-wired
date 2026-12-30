import type { TimerMode } from "../db";
import { MODE_LABELS, useTimerStore } from "../store/timerStore";

const MODES: TimerMode[] = ["focus", "shortBreak", "longBreak"];

export function ModeSelector() {
  const mode = useTimerStore((s) => s.mode);
  const strategy = useTimerStore((s) => s.strategy);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const setMode = useTimerStore((s) => s.setMode);

  const visibleModes =
    strategy === "countdown" ? (["focus"] as TimerMode[]) : MODES;

  return (
    <div className="flex items-center gap-2">
      <div
        role="tablist"
        aria-label="Timer mode"
        className="inline-flex items-center rounded-full border p-1 transition-colors duration-300"
        style={{
          backgroundColor: "var(--sw-surface)",
          borderColor: "var(--sw-border)",
        }}
      >
        {visibleModes.map((m) => {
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

      {strategy !== "pomodoro" && (
        <span
          className="rounded-full border px-2.5 py-1 text-[10px] font-medium tracking-wider uppercase"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-focus)",
          }}
        >
          {strategy}
        </span>
      )}
    </div>
  );
}
