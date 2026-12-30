export interface ThemePreset {
  id: string;
  name: string;
  scheme: "dark" | "light";
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  focus: string;
  shortBreak: string;
  longBreak: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "obsidian-amber",
    name: "Obsidian Amber",
    scheme: "dark",
    bg: "#0a0a0a",
    surface: "#171717",
    border: "#262626",
    text: "#fafafa",
    muted: "#737373",
    focus: "#fbbf24",
    shortBreak: "#34d399",
    longBreak: "#38bdf8",
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    scheme: "dark",
    bg: "#1a1b26",
    surface: "#24283b",
    border: "#3b4261",
    text: "#c0caf5",
    muted: "#737aa2",
    focus: "#7aa2f7",
    shortBreak: "#9ece6a",
    longBreak: "#bb9af7",
  },
  {
    id: "dracula",
    name: "Dracula",
    scheme: "dark",
    bg: "#282a36",
    surface: "#343746",
    border: "#44475a",
    text: "#f8f8f2",
    muted: "#8b92b2",
    focus: "#bd93f9",
    shortBreak: "#50fa7b",
    longBreak: "#ff79c6",
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    scheme: "dark",
    bg: "#1e1e2e",
    surface: "#2a2b3d",
    border: "#45475a",
    text: "#cdd6f4",
    muted: "#7f849c",
    focus: "#fab387",
    shortBreak: "#a6e3a1",
    longBreak: "#89b4fa",
  },
  {
    id: "nord",
    name: "Nord",
    scheme: "dark",
    bg: "#2e3440",
    surface: "#3b4252",
    border: "#4c566a",
    text: "#eceff4",
    muted: "#8892a4",
    focus: "#88c0d0",
    shortBreak: "#a3be8c",
    longBreak: "#81a1c1",
  },
  {
    id: "gruvbox-dark",
    name: "Gruvbox Dark",
    scheme: "dark",
    bg: "#1d2021",
    surface: "#282828",
    border: "#3c3836",
    text: "#ebdbb2",
    muted: "#928374",
    focus: "#fabd2f",
    shortBreak: "#b8bb26",
    longBreak: "#83a598",
  },
  {
    id: "monokai-pro",
    name: "Monokai Pro",
    scheme: "dark",
    bg: "#2d2a2e",
    surface: "#383539",
    border: "#4a464c",
    text: "#fcfcfa",
    muted: "#939293",
    focus: "#ffd866",
    shortBreak: "#a9dc76",
    longBreak: "#78dce8",
  },
  {
    id: "clean-light",
    name: "Clean Light",
    scheme: "light",
    bg: "#f8fafc",
    surface: "#ffffff",
    border: "#e2e8f0",
    text: "#0f172a",
    muted: "#64748b",
    focus: "#f59e0b",
    shortBreak: "#10b981",
    longBreak: "#0284c7",
  },
];

export const DEFAULT_THEME_ID = "obsidian-amber";

export function getThemeById(id: string): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function applyThemeToDocument(theme: ThemePreset): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.colorScheme = theme.scheme;
  root.style.setProperty("--sw-base-bg", theme.bg);
  root.style.setProperty("--sw-base-surface", theme.surface);
  root.style.setProperty("--sw-base-focus", theme.focus);
  root.style.setProperty("--sw-bg", theme.bg);
  root.style.setProperty("--sw-surface", theme.surface);
  root.style.setProperty("--sw-border", theme.border);
  root.style.setProperty("--sw-text", theme.text);
  root.style.setProperty("--sw-muted", theme.muted);
  root.style.setProperty("--sw-focus", theme.focus);
  root.style.setProperty("--sw-short", theme.shortBreak);
  root.style.setProperty("--sw-long", theme.longBreak);
}
