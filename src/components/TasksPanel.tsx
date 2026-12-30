import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  CheckSquare,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useTaskStore } from "../store/taskStore";
import { useModalTransition } from "../utils/useModalTransition";

interface TasksPanelProps {
  open: boolean;
  onClose: () => void;
}

export function TasksPanel({ open, onClose }: TasksPanelProps) {
  const { rendered, closing } = useModalTransition(open);
  const tasks = useTaskStore((s) => s.tasks);
  const loaded = useTaskStore((s) => s.loaded);
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const loadTasks = useTaskStore((s) => s.loadTasks);
  const addTask = useTaskStore((s) => s.addTask);
  const toggleTaskDone = useTaskStore((s) => s.toggleTaskDone);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const setActiveTask = useTaskStore((s) => s.setActiveTask);
  const clearCompletedTasks = useTaskStore((s) => s.clearCompletedTasks);

  const [title, setTitle] = useState("");
  const [estimated, setEstimated] = useState(2);
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (open && !loaded) {
      void loadTasks();
    }
  }, [open, loaded, loadTasks]);

  if (!rendered) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tags = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    await addTask({
      title: title.trim(),
      estimatedPomodoros: estimated,
      tags,
    });
    setTitle("");
    setTagInput("");
    setEstimated(2);
  };

  const completedCount = tasks.filter((t) => t.done).length;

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
            <CheckSquare
              className="h-4 w-4"
              style={{ color: "var(--sw-focus)" }}
            />
            <h2 className="text-sm font-semibold">Tasks</h2>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--sw-surface)",
                color: "var(--sw-muted)",
              }}
            >
              {tasks.filter((t) => !t.done).length} active
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tasks"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:opacity-80"
            style={{ color: "var(--sw-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Add Task Form */}
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="space-y-2.5 border-b px-5 py-4"
          style={{ borderColor: "var(--sw-border)" }}
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What are you working on?"
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition-colors"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            />
            <button
              type="submit"
              disabled={!title.trim()}
              className="flex cursor-pointer items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              style={{
                backgroundColor: "var(--sw-focus)",
                color: "var(--sw-bg)",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-muted)",
              }}
            >
              <span>Est. Pomodoros:</span>
              <input
                type="number"
                min={1}
                max={50}
                value={estimated}
                onChange={(e) =>
                  setEstimated(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                }
                className="w-10 bg-transparent text-center font-medium outline-none tabular-nums"
                style={{ color: "var(--sw-text)" }}
              />
            </label>

            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="flex-1 rounded-lg border px-2.5 py-1 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            />
          </div>
        </form>

        {/* Task List */}
        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {tasks.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-10 text-center text-xs"
              style={{
                borderColor: "var(--sw-border)",
                color: "var(--sw-muted)",
              }}
            >
              No tasks yet. Add one above to track Pomodoros against it.
            </div>
          ) : (
            tasks.map((task) => {
              const id = task.id;
              if (id === undefined) return null;
              const isActive = activeTaskId === id;
              const maxPips = Math.min(10, Math.max(task.estimatedPomodoros, task.completedPomodoros));

              return (
                <div
                  key={id}
                  className="flex items-start justify-between gap-3 rounded-xl border p-3 transition-all"
                  style={{
                    backgroundColor: "var(--sw-surface)",
                    borderColor: isActive
                      ? "var(--sw-focus)"
                      : "var(--sw-border)",
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => void toggleTaskDone(id)}
                      aria-label={task.done ? "Mark active" : "Mark done"}
                      className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors"
                      style={
                        task.done
                          ? {
                              backgroundColor: "var(--sw-short)",
                              borderColor: "var(--sw-short)",
                              color: "var(--sw-bg)",
                            }
                          : {
                              borderColor: "var(--sw-muted)",
                            }
                      }
                    >
                      {task.done && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p
                        className={`truncate text-xs font-medium ${
                          task.done ? "line-through opacity-50" : ""
                        }`}
                        style={{ color: "var(--sw-text)" }}
                      >
                        {task.title}
                      </p>

                      {/* Pips + Tags */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          className="flex items-center gap-1"
                          title={`${task.completedPomodoros} of ${task.estimatedPomodoros} Pomodoros`}
                        >
                          {Array.from({ length: maxPips }, (_, i) => (
                            <span
                              key={i}
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor:
                                  i < task.completedPomodoros
                                    ? "var(--sw-focus)"
                                    : "var(--sw-border)",
                              }}
                            />
                          ))}
                          <span
                            className="ml-1 text-[10px] tabular-nums"
                            style={{ color: "var(--sw-muted)" }}
                          >
                            {task.completedPomodoros}/{task.estimatedPomodoros}
                          </span>
                        </div>

                        {task.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded px-1.5 py-0.5 text-[10px]"
                            style={{
                              backgroundColor: "var(--sw-bg)",
                              color: "var(--sw-muted)",
                            }}
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!task.done && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTask(isActive ? null : id);
                          if (!isActive) onClose();
                        }}
                        title={isActive ? "Active task" : "Focus on this task"}
                        className="flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition-all hover:opacity-90"
                        style={
                          isActive
                            ? {
                                backgroundColor:
                                  "color-mix(in srgb, var(--sw-focus) 18%, transparent)",
                                borderColor: "var(--sw-focus)",
                                color: "var(--sw-focus)",
                              }
                            : {
                                backgroundColor: "var(--sw-bg)",
                                borderColor: "var(--sw-border)",
                                color: "var(--sw-muted)",
                              }
                        }
                      >
                        <Target className="h-3 w-3" />
                        {isActive ? "Focused" : "Focus"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void deleteTask(id)}
                      aria-label="Delete task"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors hover:text-red-400"
                      style={{ color: "var(--sw-muted)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {completedCount > 0 && (
          <div
            className="flex items-center justify-between border-t px-5 py-3"
            style={{ borderColor: "var(--sw-border)" }}
          >
            <span className="text-[11px]" style={{ color: "var(--sw-muted)" }}>
              {completedCount} completed
            </span>
            <button
              type="button"
              onClick={() => void clearCompletedTasks()}
              className="cursor-pointer text-[11px] font-medium transition-colors hover:text-red-400"
              style={{ color: "var(--sw-muted)" }}
            >
              Clear completed
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
