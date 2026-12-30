import { useState } from "react";
import {
  BellRing,
  Check,
  Clock,
  Monitor,
  Palette,
  Settings,
  X,
} from "lucide-react";
import { useSettingsStore } from "../store/settingsStore";
import { useTimerStore } from "../store/timerStore";
import { setTraySettings, type TraySettings } from "../utils/platform";
import { THEME_PRESETS } from "../utils/themes";
import { useModalTransition } from "../utils/useModalTransition";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors"
      style={{
        backgroundColor: "var(--sw-surface)",
        borderColor: "var(--sw-border)",
      }}
    >
      <div className="space-y-0.5">
        <p className="text-xs font-medium" style={{ color: "var(--sw-text)" }}>
          {label}
        </p>
        <p className="text-[11px]" style={{ color: "var(--sw-muted)" }}>
          {description}
        </p>
      </div>
      <span
        className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200"
        style={{
          backgroundColor: checked ? "var(--sw-focus)" : "var(--sw-border)",
        }}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-200 ${
            checked ? "translate-x-4.5" : "translate-x-1"
          }`}
          style={{ backgroundColor: "var(--sw-bg)" }}
        />
      </span>
    </button>
  );
}

export function SettingsPanel({ open, onClose }: SettingsPanelProps) {
  const { rendered, closing } = useModalTransition(open);
  const themeId = useSettingsStore((s) => s.themeId);
  const setTheme = useSettingsStore((s) => s.setTheme);

  const durationsMin = useTimerStore((s) => s.durationsMin);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const overtimeEnabled = useTimerStore((s) => s.overtimeEnabled);
  const warningsEnabled = useTimerStore((s) => s.warningsEnabled);
  const flowtimeBreakRatio = useTimerStore((s) => s.flowtimeBreakRatio);
  const alwaysOnTop = useTimerStore((s) => s.alwaysOnTop);
  const breakAlwaysOnTop = useTimerStore((s) => s.breakAlwaysOnTop);

  const setDurations = useTimerStore((s) => s.setDurations);
  const setOvertimeEnabled = useTimerStore((s) => s.setOvertimeEnabled);
  const setWarningsEnabled = useTimerStore((s) => s.setWarningsEnabled);
  const setFlowtimeBreakRatio = useTimerStore((s) => s.setFlowtimeBreakRatio);
  const setAlwaysOnTop = useTimerStore((s) => s.setAlwaysOnTop);
  const setBreakAlwaysOnTop = useTimerStore((s) => s.setBreakAlwaysOnTop);

  const [tray, setTray] = useState<TraySettings>({
    minimizeToTray: true,
    closeToTray: true,
    showTrayProgress: true,
  });

  if (!rendered) return null;

  const updateTray = (patch: Partial<TraySettings>) => {
    const next = { ...tray, ...patch };
    setTray(next);
    void setTraySettings(next);
  };

  return (
    <div
      className={`${closing ? "animate-backdrop-out" : "animate-backdrop-in"} fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm`}
      onClick={onClose}
    >
      <div
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl transition-colors duration-300`}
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

          {/* Timer Behavior */}
          <div className="space-y-2.5">
            <span
              className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase"
              style={{ color: "var(--sw-muted)" }}
            >
              <BellRing className="h-3.5 w-3.5" />
              Flow &amp; Alerts
            </span>

            <ToggleRow
              label="Overtime Count-Up"
              description="Continue counting (+MM:SS) after a session ends instead of auto-advancing."
              checked={overtimeEnabled}
              onChange={setOvertimeEnabled}
            />

            <ToggleRow
              label="Pre-Break & Break-End Warnings"
              description="Show a subtle warning toast 60s and 15s before a phase ends."
              checked={warningsEnabled}
              onChange={setWarningsEnabled}
            />

            <div
              className="flex items-center justify-between gap-3 rounded-xl border p-3"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
              }}
            >
              <div className="space-y-0.5">
                <p className="text-xs font-medium">Flowtime Break Ratio</p>
                <p className="text-[11px]" style={{ color: "var(--sw-muted)" }}>
                  Earn 1m of break per N minutes of Flowtime focus
                </p>
              </div>
              <input
                type="number"
                min={1}
                max={20}
                value={flowtimeBreakRatio}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val) && val >= 1) {
                    setFlowtimeBreakRatio(val);
                  }
                }}
                className="w-14 rounded-lg border px-2 py-1 text-center text-xs font-medium outline-none tabular-nums"
                style={{
                  backgroundColor: "var(--sw-bg)",
                  borderColor: "var(--sw-border)",
                  color: "var(--sw-text)",
                }}
              />
            </div>
          </div>

          {/* Desktop Window & Tray */}
          <div className="space-y-2.5">
            <span
              className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase"
              style={{ color: "var(--sw-muted)" }}
            >
              <Monitor className="h-3.5 w-3.5" />
              Window &amp; Tray
            </span>

            <ToggleRow
              label="Always on Top"
              description="Keep Stay-Wired floating above other windows during focus."
              checked={alwaysOnTop}
              onChange={(v) => void setAlwaysOnTop(v)}
            />

            <ToggleRow
              label="Always on Top During Breaks"
              description="Keep the window pinned above others even while on break."
              checked={breakAlwaysOnTop}
              onChange={setBreakAlwaysOnTop}
            />

            <ToggleRow
              label="Minimize to System Tray"
              description="Hide to the tray instead of the taskbar when minimized."
              checked={tray.minimizeToTray}
              onChange={(v) => updateTray({ minimizeToTray: v })}
            />

            <ToggleRow
              label="Close to System Tray"
              description="Keep timer running in the tray when closing the window."
              checked={tray.closeToTray}
              onChange={(v) => updateTray({ closeToTray: v })}
            />

            <ToggleRow
              label="Show Progress in Tray"
              description="Update tray tooltip and icon with remaining time."
              checked={tray.showTrayProgress}
              onChange={(v) => updateTray({ showTrayProgress: v })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
