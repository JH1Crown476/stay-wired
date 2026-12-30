import { Check, Clock, Palette, Settings, X } from "lucide-react";
import { useSettingsStore } from "../store/settingsStore";
import { useTimerStore } from "../store/timerStore";
import { THEME_PRESETS } from "../utils/themes";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsPanel({ open, onClose }: SettingsPanelProps) {
  const themeId = useSettingsStore((s) => s.themeId);
  const setTheme = useSettingsStore((s) => s.setTheme);

  const durationsMin = useTimerStore((s) => s.durationsMin);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const setDurations = useTimerStore((s) => s.setDurations);

  if (!open) return null;

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-modal-in flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl transition-colors duration-300"
        style={{
          backgroundColor: "var(--sw-bg)",
          borderColor: "var(--sw-border)",
          color: "var(--sw-text)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: "var(--sw-border)" }}
        >
          <div className="flex items-center gap-2.5">
            <Settings className="h-4 w-4" style={{ color: "var(--sw-focus)" }} />
            <h2 className="text-sm font-semibold">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:opacity-80"
            style={{ color: "var(--sw-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {/* VS Code-style Theme Picker */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span
                className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase"
                style={{ color: "var(--sw-muted)" }}
              >
                <Palette className="h-3.5 w-3.5" />
                Color Theme
              </span>
              <span className="text-[11px]" style={{ color: "var(--sw-muted)" }}>
                Instant preview
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((theme) => {
                const active = themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => void setTheme(theme.id)}
                    className="group relative flex cursor-pointer flex-col gap-2.5 rounded-xl border p-3 text-left transition-all duration-200 hover:scale-[1.01] active:scale-[0.99]"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: active ? theme.focus : theme.border,
                      boxShadow: active ? `0 0 0 1px ${theme.focus}` : "none",
                      color: theme.text,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">{theme.name}</span>
                      {active ? (
                        <span
                          className="flex h-4 w-4 items-center justify-center rounded-full"
                          style={{
                            backgroundColor: theme.focus,
                            color: theme.bg,
                          }}
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      ) : (
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] uppercase"
                          style={{
                            backgroundColor: theme.bg,
                            color: theme.muted,
                          }}
                        >
                          {theme.scheme}
                        </span>
                      )}
                    </div>

                    {/* Palette Swatch Strip */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-3 w-6 rounded-full border"
                        style={{
                          backgroundColor: theme.bg,
                          borderColor: theme.border,
                        }}
                        title="Background"
                      />
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: theme.focus }}
                        title="Focus"
                      />
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: theme.shortBreak }}
                        title="Short Break"
                      />
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: theme.longBreak }}
                        title="Long Break"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timer Durations */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span
                className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase"
                style={{ color: "var(--sw-muted)" }}
              >
                <Clock className="h-3.5 w-3.5" />
                Timer Durations (min)
              </span>
              {commitmentActive && (
                <span className="text-[10px]" style={{ color: "var(--sw-focus)" }}>
                  Applies next session
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  ["focus", "Focus"],
                  ["shortBreak", "Short Break"],
                  ["longBreak", "Long Break"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex flex-col gap-1.5 rounded-xl border p-2.5"
                  style={{
                    backgroundColor: "var(--sw-surface)",
                    borderColor: "var(--sw-border)",
                  }}
                >
                  <span
                    className="text-[10px] font-medium"
                    style={{ color: "var(--sw-muted)" }}
                  >
                    {label}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={durationsMin[key]}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val >= 1) {
                        setDurations({ ...durationsMin, [key]: val });
                      }
                    }}
                    className="w-full bg-transparent text-sm font-medium outline-none tabular-nums"
                    style={{ color: "var(--sw-text)" }}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
