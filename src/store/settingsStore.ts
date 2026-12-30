import { create } from "zustand";
import { db } from "../db";
import {
  applyThemeToDocument,
  DEFAULT_THEME_ID,
  getThemeById,
} from "../utils/themes";

const APP_SETTINGS_ID = "default";

interface SettingsState {
  loaded: boolean;
  themeId: string;
  loadSettings: () => Promise<void>;
  setTheme: (themeId: string) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  loaded: false,
  themeId: DEFAULT_THEME_ID,

  loadSettings: async () => {
    if (get().loaded) return;
    const saved = await db.appSettings.get(APP_SETTINGS_ID);
    const themeId = saved?.themeId ?? DEFAULT_THEME_ID;
    applyThemeToDocument(getThemeById(themeId));
    if (!saved) {
      await db.appSettings.put({ id: APP_SETTINGS_ID, themeId });
    }
    set({ loaded: true, themeId });
  },

  setTheme: async (themeId: string) => {
    const theme = getThemeById(themeId);
    applyThemeToDocument(theme);
    set({ themeId: theme.id });
    await db.appSettings.put({ id: APP_SETTINGS_ID, themeId: theme.id });
  },
}));
