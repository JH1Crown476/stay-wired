import { create } from "zustand";
import { db, type TaskRecord } from "../db";

export interface AddTaskInput {
  title: string;
  estimatedPomodoros?: number;
  tags?: string[];
}

export type UpdateTaskPatch = Partial<
  Pick<
    TaskRecord,
    "title" | "estimatedPomodoros" | "completedPomodoros" | "tags" | "done"
  >
>;

export interface TaskState {
  tasks: TaskRecord[];
  loaded: boolean;
  activeTaskId: number | null;

  loadTasks: () => Promise<void>;
  addTask: (input: AddTaskInput) => Promise<TaskRecord | null>;
  updateTask: (id: number, patch: UpdateTaskPatch) => Promise<void>;
  toggleTaskDone: (id: number) => Promise<void>;
  deleteTask: (id: number) => Promise<void>;
  setActiveTask: (id: number | null) => void;
  incrementTaskPomodoro: (id: number) => Promise<void>;
  clearCompletedTasks: () => Promise<void>;
}

function normalizeTags(tags?: string[]): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      out.push(trimmed);
    }
  }
  return out;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  loaded: false,
  activeTaskId: null,

  loadTasks: async () => {
    if (get().loaded) return;
    const tasks = await db.tasks.orderBy("createdAt").reverse().toArray();
    set({ tasks, loaded: true });
  },

  addTask: async (input: AddTaskInput) => {
    const title = input.title.trim();
    if (!title) return null;

    const now = Date.now();
    const estimatedPomodoros = Math.max(
      1,
      Math.min(50, Math.round(input.estimatedPomodoros ?? 1))
    );
    const record: TaskRecord = {
      title,
      estimatedPomodoros,
      completedPomodoros: 0,
      tags: normalizeTags(input.tags),
      done: false,
      createdAt: now,
      updatedAt: now,
    };

    const id = await db.tasks.add(record);
    const created: TaskRecord = { ...record, id };
    set((state) => ({
      tasks: [created, ...state.tasks],
      activeTaskId: state.activeTaskId ?? id,
    }));
    return created;
  },

  updateTask: async (id: number, patch: UpdateTaskPatch) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;

    const nextPatch: Partial<TaskRecord> = {
      ...patch,
      updatedAt: Date.now(),
    };
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim();
      if (!trimmed) return;
      nextPatch.title = trimmed;
    }
    if (patch.estimatedPomodoros !== undefined) {
      nextPatch.estimatedPomodoros = Math.max(
        1,
        Math.min(50, Math.round(patch.estimatedPomodoros))
      );
    }
    if (patch.tags !== undefined) {
      nextPatch.tags = normalizeTags(patch.tags);
    }

    await db.tasks.update(id, nextPatch);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...nextPatch } : t)),
    }));
  },

  toggleTaskDone: async (id: number) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;
    const done = !existing.done;
    const updatedAt = Date.now();
    await db.tasks.update(id, { done, updatedAt });
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, done, updatedAt } : t
      ),
      activeTaskId:
        done && state.activeTaskId === id ? null : state.activeTaskId,
    }));
  },

  deleteTask: async (id: number) => {
    await db.tasks.delete(id);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
      activeTaskId: state.activeTaskId === id ? null : state.activeTaskId,
    }));
  },

  setActiveTask: (id: number | null) => {
    set({ activeTaskId: id });
  },

  incrementTaskPomodoro: async (id: number) => {
    const existing =
      get().tasks.find((t) => t.id === id) ?? (await db.tasks.get(id));
    if (!existing) return;
    const completedPomodoros = existing.completedPomodoros + 1;
    const updatedAt = Date.now();
    await db.tasks.update(id, { completedPomodoros, updatedAt });
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, completedPomodoros, updatedAt } : t
      ),
    }));
  },

  clearCompletedTasks: async () => {
    const completedIds = get()
      .tasks.filter((t) => t.done && t.id !== undefined)
      .map((t) => t.id as number);
    if (completedIds.length === 0) return;

    await db.tasks.bulkDelete(completedIds);
    const idSet = new Set(completedIds);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id === undefined || !idSet.has(t.id)),
      activeTaskId:
        state.activeTaskId !== null && idSet.has(state.activeTaskId)
          ? null
          : state.activeTaskId,
    }));
  },
}));
