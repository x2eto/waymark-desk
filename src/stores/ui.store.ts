import { create } from 'zustand';

interface UIState {
  activeTaskId: string | null;
  sidebarCollapsed: boolean;
  openTaskSheet: (taskId: string) => void;
  closeTaskSheet: () => void;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeTaskId: null,
  sidebarCollapsed: false,
  openTaskSheet: (taskId) => set({ activeTaskId: taskId }),
  closeTaskSheet: () => set({ activeTaskId: null }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
