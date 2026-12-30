import Dexie, { type Table } from "dexie";

export type TimerMode = "focus" | "shortBreak" | "longBreak";
export type TimerStrategy = "pomodoro" | "flowtime" | "countdown";
export type SessionStatus = "completed" | "abandoned";
export type BlockMode = "proxy" | "hosts" | "both";

export interface SessionRecord {
  id?: number;
  mode: TimerMode;
  strategy?: TimerStrategy;
  durationSeconds: number;
  completedAt: number;
  status: SessionStatus;
  startedAt: number;
  endedAt: number;
  timezoneOffset: number;
  tags: string[];
  taskId: number | null;
  distractingSeconds: number;
  notes: string;
}

export interface TaskRecord {
  id?: number;
  title: string;
  estimatedPomodoros: number;
  completedPomodoros: number;
  tags: string[];
  done: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TimerSnapshotRecord {
  id: string;
  strategy: TimerStrategy;
  mode: TimerMode;
  status: "idle" | "running" | "paused";
  startedAt: number | null;
  endTimeWallClock: number | null;
  checkpointElapsedMs: number;
  totalMs: number;
  overtimeMs: number;
  overtimeEnabled: boolean;
  completedFocusCount: number;
  lastWorkEndTime: number | null;
  commitmentActive: boolean;
  targetSessions: number;
  completedInCommitment: number;
  strictMode: boolean;
  activeTaskId: number | null;
  sessionTags: string[];
  zenMode: boolean;
  updatedAt: number;
}

export interface BlockerSettingsRecord {
  id: string;
  enabled: boolean;
  mode: BlockMode;
  domains: string[];
  apps: string[];
}

export interface AppSettingsRecord {
  id: string;
  themeId: string;
}

class StayWiredDB extends Dexie {
  sessions!: Table<SessionRecord, number>;
  blockerSettings!: Table<BlockerSettingsRecord, string>;
  appSettings!: Table<AppSettingsRecord, string>;
  tasks!: Table<TaskRecord, number>;
  timerSnapshot!: Table<TimerSnapshotRecord, string>;

  constructor() {
    super("stay-wired-db");
    this.version(1).stores({
      sessions: "++id, mode, completedAt",
    });
    this.version(2).stores({
      sessions: "++id, mode, completedAt",
      blockerSettings: "id",
    });
    this.version(3).stores({
      sessions: "++id, mode, completedAt",
      blockerSettings: "id",
      appSettings: "id",
    });
    this.version(4)
      .stores({
        sessions:
          "++id, mode, status, startedAt, endedAt, completedAt, taskId, *tags",
        blockerSettings: "id",
        appSettings: "id",
        tasks: "++id, done, createdAt, *tags",
        timerSnapshot: "id",
      })
      .upgrade((tx) => {
        return tx
          .table("sessions")
          .toCollection()
          .modify((session: Record<string, unknown>) => {
            const completedAt =
              typeof session.completedAt === "number"
                ? session.completedAt
                : Date.now();
            const durationSeconds =
              typeof session.durationSeconds === "number"
                ? session.durationSeconds
                : 0;
            if (session.status === undefined) session.status = "completed";
            if (session.endedAt === undefined) session.endedAt = completedAt;
            if (session.startedAt === undefined) {
              session.startedAt = Math.max(
                0,
                completedAt - durationSeconds * 1000
              );
            }
            if (session.timezoneOffset === undefined) {
              session.timezoneOffset = new Date(completedAt).getTimezoneOffset();
            }
            if (!Array.isArray(session.tags)) session.tags = [];
            if (session.taskId === undefined) session.taskId = null;
            if (session.distractingSeconds === undefined) {
              session.distractingSeconds = 0;
            }
            if (session.notes === undefined) session.notes = "";
          });
      });
  }
}

export const db = new StayWiredDB();
