/**
 * Core domain types for STUDY LABS.
 * All structures are serializable for localStorage persistence and JSON backup.
 */

export type Priority = 'High' | 'Medium' | 'Low';

export type TaskLevel = 1 | 2 | 3;

export type TopicStatus = 'Not Started' | 'In Progress' | 'Completed';

export type ThemeMode = 'light' | 'dark';

export type AccentPreset = 'cobalt' | 'emerald' | 'indigo' | 'amber' | 'rose';

export type NavSection = 'dashboard' | 'planner' | 'datesheet' | 'marks';

export type PlannerTab = 'tasks' | 'syllabus';

export type ScoreCategory = 'Mock Test' | 'Datesheet Exam';

export interface ExamScoreEntry {
  id: string;
  category: ScoreCategory;
  linkedExamId?: string;
  subjectId?: string;
  subjectName: string;
  examName: string;
  examType: string;
  testDate: string; // YYYY-MM-DD
  marksScored: number;
  maxMarks: number;
  mistakeAnalysis: string;
  createdAt: string;
}

export interface StudyActivityDay {
  date: string; // YYYY-MM-DD
  manualCheckIn: boolean;
  completedTasks: string[];
  completedTopics: string[];
  loggedScores: string[];
}

export interface StudyTask {
  id: string;
  title: string;
  notes?: string;
  subjectId?: string;
  priority: Priority;
  level: TaskLevel;
  completed: boolean;
  dueDate?: string; // YYYY-MM-DD
  order: number;
  createdAt: string;
}

export interface SyllabusTopic {
  id: string;
  title: string;
  priority: Priority;
  status: TopicStatus;
  completed: boolean;
  targetPeriod?: string; // e.g., "Jan 2027", "Q1", "Sep"
  isImportant: boolean;
  order: number;
}

export interface SyllabusChapter {
  id: string;
  title: string;
  priority: Priority;
  order: number;
  topics: SyllabusTopic[];
}

export interface Subject {
  id: string;
  name: string;
  code?: string;
  color: string; // Hex color for subtle subject bar/indicator
  order: number; // Custom study sequence (0 = 1st Priority Subject)
  chapters: SyllabusChapter[];
}

export interface ExamEntry {
  id: string;
  subjectId?: string;
  subjectName: string;
  examName: string; // e.g., "Mid-Term", "Unit Test 2", "Final Exam"
  examDate: string; // YYYY-MM-DD
  examTime: string; // HH:MM (24-hour)
  shiftLabel?: string; // e.g., "Morning Shift (09:00 AM - 12:00 PM)"
  syllabusScope: string; // Chapters/topics included
  room?: string;
}

export interface StudyPreferences {
  theme: ThemeMode;
  accent: AccentPreset;
  sidebarCollapsed: boolean;
}

export interface StudyLabsWorkspace {
  version: number;
  tasks: StudyTask[];
  subjects: Subject[];
  exams: ExamEntry[];
  scores: ExamScoreEntry[];
  studyLog: Record<string, StudyActivityDay>;
  weeklyStudyGoalDays: number;
  preferences: StudyPreferences;
  hasSampleData: boolean;
}
