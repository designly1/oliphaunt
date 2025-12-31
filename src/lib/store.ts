import { create } from "zustand";

interface AppState {
  // Manage page tab state
  manageTab: string;
  setManageTab: (tab: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // Manage page - default to "info" tab
  manageTab: "info",
  setManageTab: (tab) => set({ manageTab: tab }),
}));
