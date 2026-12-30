import { useState } from "react";
import { AlertTriangle, Lock, Minus, Plus, ShieldCheck } from "lucide-react";
import { useBlockerStore } from "../store/blockerStore";
import { useTimerStore } from "../store/timerStore";

const PRESETS = [2, 4, 5, 6, 8];

interface CommitmentSetupProps {
  onOpenBlocker: () => void;
}

export function CommitmentSetup({ onOpenBlocker }: CommitmentSetupProps) {
  const defaultTarget = useTimerStore((s) => s.targetSessions);
  const startCommitment = useTimerStore((s) => s.startCommitment);
  const durationsMin = useTimerStore((s) => s.durationsMin);

  const blockerEnabled = useBlockerStore((s) => s.enabled);
  const domainsCount = useBlockerStore((s) => s.domains.length);
  const appsCount = useBlockerStore((s) => s.apps.length);

  const [sessions, setSessions] = useState(defaultTarget);
  const totalFocusMinutes = sessions * durationsMin.focus;

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
      <div className="space-y-1.5">
        <span
          className="text-[11px] font-medium tracking-[0.2em] uppercase"
          style={{ color: "var(--sw-focus)" }}
        >
          Set Your Focus Goal
        </span>
        <h1
          className="text-2xl font-light tracking-tight"
          style={{ color: "var(--sw-text)" }}
        >
          How many sessions today?
        </h1>
        <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
          {sessions} × {durationsMin.focus}m focus ({totalFocusMinutes} min total)
        </p>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-5">
        <button
          type="button"
          onClick={() => setSessions((n) => Math.max(1, n - 1))}
          aria-label="Decrease sessions"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-text)",
          }}
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className="w-20 text-center">
          <span
            className="text-5xl font-light tabular-nums transition-all duration-200"
            style={{ color: "var(--sw-text)" }}
          >
            {sessions}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSessions((n) => Math.min(12, n + 1))}
          aria-label="Increase sessions"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-text)",
          }}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Presets */}
      <div className="flex items-center gap-2">
        {PRESETS.map((preset) => {
          const active = sessions === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => setSessions(preset)}
              className="cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 active:scale-95"
              style={
                active
                  ? {
                      borderColor:
                        "color-mix(in srgb, var(--sw-focus) 60%, transparent)",
                      backgroundColor:
                        "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
                      color: "var(--sw-focus)",
                    }
                  : {
                      borderColor: "var(--sw-border)",
                      backgroundColor: "var(--sw-surface)",
                      color: "var(--sw-muted)",
                    }
              }
            >
              {preset}
            </button>
          );
        })}
      </div>

      {/* Warning banner */}
      <div
        className="w-full rounded-xl border p-3.5 text-left"
        style={{
          borderColor: "color-mix(in srgb, var(--sw-focus) 30%, transparent)",
          backgroundColor:
            "color-mix(in srgb, var(--sw-focus) 10%, transparent)",
        }}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "var(--sw-focus)" }}
          />
          <div className="space-y-1">
            <p
              className="text-xs font-medium"
              style={{ color: "var(--sw-text)" }}
            >
              Distraction shield stays locked
            </p>
            <p
              className="text-[11px] leading-relaxed"
              style={{ color: "var(--sw-muted)" }}
            >
              {blockerEnabled
                ? `Blocking ${domainsCount} websites and ${appsCount} apps until all ${sessions} sessions finish or you explicitly release the commitment.`
                : "Focus Blocker is currently turned off. You can enable it before locking in."}
            </p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex w-full flex-col gap-2.5">
        <button
          type="button"
          onClick={() => startCommitment(sessions)}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-lg transition-all duration-200 hover:scale-[1.01] hover:opacity-95 active:scale-[0.98]"
          style={{
            backgroundColor: "var(--sw-focus)",
            color: "var(--sw-bg)",
          }}
        >
          <Lock className="h-4 w-4" />
          Lock In &amp; Start ({sessions}{" "}
          {sessions === 1 ? "Session" : "Sessions"})
        </button>

        <button
          type="button"
          onClick={onOpenBlocker}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs transition-colors hover:opacity-90"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Configure Blocked Sites &amp; Apps
        </button>
      </div>
    </div>
  );
}
