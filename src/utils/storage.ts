import type { StudyLabsWorkspace } from '../types/study';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { parseWorkspaceBackup } from './studyLogic';

const STORAGE_KEY = 'study_labs_workspace_v1';

export function loadWorkspace(): StudyLabsWorkspace {
  if (typeof window === 'undefined') {
    return createSampleWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createSampleWorkspace();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = parseWorkspaceBackup(raw);
    if (parsed) {
      return parsed;
    }
  } catch {
    // Fallback cleanly if storage is unavailable or corrupted
  }
  return createSampleWorkspace();
}

export function saveWorkspace(workspace: StudyLabsWorkspace): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
