import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Download,
  EyeOff,
  FileJson,
  X,
} from "lucide-react";
import { db, type SessionRecord, type TaskRecord } from "../db";
import { useModalTransition } from "../utils/useModalTransition";

interface AnalyticsPanelProps {
  open: boolean;
  onClose: () => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatHoursMin(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function downloadBlob(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AnalyticsPanel({ open, onClose }: AnalyticsPanelProps) {
  const { rendered, closing } = useModalTransition(open);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    Promise.all([db.sessions.toArray(), db.tasks.toArray()])
      .then(([s, t]) => {
        if (!active) return;
        setSessions(s);
        setTasks(t);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfWeek = startOfToday - now.getDay() * 86_400_000;
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).getTime();

    const focusSessions = sessions.filter((s) => s.mode === "focus");
    const completedFocus = focusSessions.filter(
      (s) => s.status === "completed"
    );
    const abandonedFocus = focusSessions.filter(
      (s) => s.status === "abandoned"
    );

    let todaySec = 0;
    let weekSec = 0;
    let monthSec = 0;
    let totalFocusSec = 0;
    let totalDistractingSec = 0;

    const hourly = Array.from({ length: 24 }, () => 0);
    const weekday = Array.from({ length: 7 }, () => 0);
    const dayMap = new Map<string, number>();
    const tagMap = new Map<string, number>();
    const taskMap = new Map<number, number>();

    for (const s of focusSessions) {
      const ts = s.completedAt || s.endedAt;
      const sec = s.durationSeconds || 0;
      totalFocusSec += sec;
      totalDistractingSec += s.distractingSeconds || 0;

      if (ts >= startOfToday) todaySec += sec;
      if (ts >= startOfWeek) weekSec += sec;
      if (ts >= startOfMonth) monthSec += sec;

      const d = new Date(ts);
      hourly[d.getHours()] += sec / 60;
      weekday[d.getDay()] += sec / 60;

      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      dayMap.set(dayKey, (dayMap.get(dayKey) ?? 0) + sec / 60);

      for (const tag of s.tags ?? []) {
        tagMap.set(tag, (tagMap.get(tag) ?? 0) + sec);
      }
      if (s.taskId !== null && s.taskId !== undefined) {
        taskMap.set(s.taskId, (taskMap.get(s.taskId) ?? 0) + sec);
      }
    }

    // Last 84 days (12 weeks) heatmap
    const heatmapDays: { key: string; minutes: number }[] = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(startOfToday - i * 86_400_000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      heatmapDays.push({ key, minutes: dayMap.get(key) ?? 0 });
    }

    const taskTitleById = new Map<number, string>();
    for (const t of tasks) {
      if (t.id !== undefined) taskTitleById.set(t.id, t.title);
    }

    const topTags = Array.from(tagMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const topTasks = Array.from(taskMap.entries())
      .map(([id, sec]) => ({
        title: taskTitleById.get(id) ?? `Task #${id}`,
        sec,
      }))
      .sort((a, b) => b.sec - a.sec)
      .slice(0, 5);

    const completionRate =
      focusSessions.length > 0
        ? Math.round((completedFocus.length / focusSessions.length) * 100)
        : 0;

    return {
      todaySec,
      weekSec,
      monthSec,
      totalFocusSec,
      totalDistractingSec,
      completedCount: completedFocus.length,
      abandonedCount: abandonedFocus.length,
      completionRate,
      hourly,
      weekday,
      heatmapDays,
      topTags,
      topTasks,
    };
  }, [sessions, tasks]);

  if (!open) return null;

  const maxHourly = Math.max(1, ...stats.hourly);
  const maxWeekday = Math.max(1, ...stats.weekday);
  const maxHeat = Math.max(1, ...stats.heatmapDays.map((d) => d.minutes));

  const exportJson = () => {
    downloadBlob(
      JSON.stringify(sessions, null, 2),
      "stay-wired-sessions.json",
      "application/json"
    );
  };

  const exportCsv = () => {
    const header = [
      "id",
      "mode",
      "strategy",
      "status",
      "durationSeconds",
      "distractingSeconds",
      "startedAt",
      "endedAt",
      "tags",
      "taskId",
      "notes",
    ].join(",");
    const rows = sessions.map((s) =>
      [
        s.id ?? "",
        s.mode,
        s.strategy ?? "pomodoro",
        s.status,
        s.durationSeconds,
        s.distractingSeconds ?? 0,
        new Date(s.startedAt).toISOString(),
        new Date(s.endedAt).toISOString(),
        `"${(s.tags ?? []).join(";")}"`,
        s.taskId ?? "",
        `"${(s.notes ?? "").replace(/"/g, '""')}"`,
      ].join(",")
    );
    downloadBlob(
      [header, ...rows].join("\n"),
      "stay-wired-sessions.csv",
      "text/csv;charset=utf-8;"
    );
  };

  if (!rendered) return null;

  return (
    <div
      className={`${closing ? "animate-backdrop-out" : "animate-backdrop-in"} fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm`}
      onClick={onClose}
    >
      <div
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl transition-colors duration-300`}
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
            <BarChart3
              className="h-4 w-4"
              style={{ color: "var(--sw-focus)" }}
            />
            <h2 className="text-sm font-semibold">Focus Analytics</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-85"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <Download className="h-3 w-3" />
              CSV
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-85"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <FileJson className="h-3 w-3" />
              JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close analytics"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:opacity-80"
              style={{ color: "var(--sw-muted)" }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-10 text-center text-xs" style={{ color: "var(--sw-muted)" }}>
              Loading session history...
            </p>
          ) : (
            <>
              {/* Totals + Completion Rate */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Today", value: formatHoursMin(stats.todaySec) },
                  { label: "This Week", value: formatHoursMin(stats.weekSec) },
                  { label: "This Month", value: formatHoursMin(stats.monthSec) },
                  {
                    label: "Completion",
                    value: `${stats.completionRate}%`,
                    sub: `${stats.completedCount} done · ${stats.abandonedCount} left`,
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border p-3"
                    style={{
                      backgroundColor: "var(--sw-surface)",
                      borderColor: "var(--sw-border)",
                    }}
                  >
                    <span
                      className="text-[10px] font-medium uppercase"
                      style={{ color: "var(--sw-muted)" }}
                    >
                      {card.label}
                    </span>
                    <div
                      className="mt-1 text-xl font-semibold tabular-nums"
                      style={{ color: "var(--sw-text)" }}
                    >
                      {card.value}
                    </div>
                    {card.sub && (
                      <div
                        className="mt-0.5 text-[10px]"
                        style={{ color: "var(--sw-muted)" }}
                      >
                        {card.sub}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Focus Telemetry */}
              <div
                className="flex items-center justify-between rounded-xl border p-3.5"
                style={{
                  backgroundColor: "var(--sw-surface)",
                  borderColor: "var(--sw-border)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  <EyeOff
                    className="h-4 w-4"
                    style={{ color: "var(--sw-long)" }}
                  />
                  <div>
                    <p className="text-xs font-medium">Focus Telemetry</p>
                    <p
                      className="text-[11px]"
                      style={{ color: "var(--sw-muted)" }}
                    >
                      Focused time vs distracting app time recorded on desktop
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className="text-xs font-semibold tabular-nums"
                    style={{ color: "var(--sw-short)" }}
                  >
                    {formatHoursMin(stats.totalFocusSec)} focused
                  </span>
                  <p
                    className="text-[11px] tabular-nums"
                    style={{ color: "var(--sw-muted)" }}
                  >
                    {formatHoursMin(stats.totalDistractingSec)} distracting
                  </p>
                </div>
              </div>

              {/* Hourly & Weekday Charts */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--sw-surface)",
                    borderColor: "var(--sw-border)",
                  }}
                >
                  <p
                    className="mb-3 text-[11px] font-medium uppercase"
                    style={{ color: "var(--sw-muted)" }}
                  >
                    Hourly Focus (00:00 – 23:00)
                  </p>
                  <div className="flex h-24 items-end gap-1">
                    {stats.hourly.map((min, hr) => (
                      <div
                        key={hr}
                        className="flex-1 rounded-t transition-all"
                        style={{
                          height: `${Math.max(4, Math.round((min / maxHourly) * 100))}%`,
                          backgroundColor:
                            min > 0 ? "var(--sw-focus)" : "var(--sw-border)",
                          opacity: min > 0 ? 0.9 : 0.4,
                        }}
                        title={`${String(hr).padStart(2, "0")}:00 — ${Math.round(min)}m`}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--sw-surface)",
                    borderColor: "var(--sw-border)",
                  }}
                >
                  <p
                    className="mb-3 text-[11px] font-medium uppercase"
                    style={{ color: "var(--sw-muted)" }}
                  >
                    Weekday Distribution
                  </p>
                  <div className="flex h-24 items-end gap-2">
                    {stats.weekday.map((min, idx) => (
                      <div
                        key={WEEKDAYS[idx]}
                        className="flex flex-1 flex-col items-center gap-1"
                      >
                        <div className="flex h-18 w-full items-end">
                          <div
                            className="w-full rounded-t transition-all"
                            style={{
                              height: `${Math.max(6, Math.round((min / maxWeekday) * 100))}%`,
                              backgroundColor:
                                min > 0 ? "var(--sw-short)" : "var(--sw-border)",
                              opacity: min > 0 ? 0.9 : 0.4,
                            }}
                            title={`${WEEKDAYS[idx]}: ${Math.round(min)}m`}
                          />
                        </div>
                        <span
                          className="text-[9px]"
                          style={{ color: "var(--sw-muted)" }}
                        >
                          {WEEKDAYS[idx]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 12-Week Activity Heatmap */}
              <div
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: "var(--sw-surface)",
                  borderColor: "var(--sw-border)",
                }}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span
                    className="flex items-center gap-1.5 text-[11px] font-medium uppercase"
                    style={{ color: "var(--sw-muted)" }}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    12-Week Activity Heatmap
                  </span>
                  <span className="text-[10px]" style={{ color: "var(--sw-muted)" }}>
                    Last 84 days
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  {stats.heatmapDays.map((d) => {
                    const ratio = d.minutes / maxHeat;
                    const pct =
                      d.minutes === 0 ? 0 : Math.max(20, Math.round(ratio * 100));
                    return (
                      <div
                        key={d.key}
                        className="aspect-square rounded-sm"
                        style={{
                          backgroundColor:
                            pct === 0
                              ? "var(--sw-bg)"
                              : `color-mix(in srgb, var(--sw-focus) ${pct}%, var(--sw-bg))`,
                        }}
                        title={`${d.key}: ${Math.round(d.minutes)}m`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Tag & Task Breakdown */}
              {(stats.topTags.length > 0 || stats.topTasks.length > 0) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: "var(--sw-surface)",
                      borderColor: "var(--sw-border)",
                    }}
                  >
                    <p
                      className="mb-2 text-[11px] font-medium uppercase"
                      style={{ color: "var(--sw-muted)" }}
                    >
                      By Tag
                    </p>
                    {stats.topTags.length === 0 ? (
                      <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
                        No tagged sessions yet
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {stats.topTags.map(([tag, sec]) => (
                          <div
                            key={tag}
                            className="flex items-center justify-between text-xs"
                          >
                            <span>#{tag}</span>
                            <span
                              className="tabular-nums"
                              style={{ color: "var(--sw-muted)" }}
                            >
                              {formatHoursMin(sec)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: "var(--sw-surface)",
                      borderColor: "var(--sw-border)",
                    }}
                  >
                    <p
                      className="mb-2 text-[11px] font-medium uppercase"
                      style={{ color: "var(--sw-muted)" }}
                    >
                      By Task
                    </p>
                    {stats.topTasks.length === 0 ? (
                      <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
                        No task-linked sessions yet
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {stats.topTasks.map((t) => (
                          <div
                            key={t.title}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate">{t.title}</span>
                            <span
                              className="shrink-0 tabular-nums"
                              style={{ color: "var(--sw-muted)" }}
                            >
                              {formatHoursMin(t.sec)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
