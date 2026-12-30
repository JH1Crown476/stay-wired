import Dexie, { type Table } from "dexie";

export type TimerMode = "focus" | "shortBreak" | "longBreak";
export type BlockMode = "proxy" | "hosts" | "both";

export interface SessionRecord {
  id?: number;
  mode: TimerMode;
  durationSeconds: number;
  completedAt: number;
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
  }
}

export const db = new StayWiredDB();
