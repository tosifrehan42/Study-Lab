import type {
  ExamEntry,
  ExamScoreEntry,
  Priority,
  StudyActivityDay,
  StudyLabsWorkspace,
  StudyTask,
  Subject,
  SyllabusChapter,
  SyllabusTopic,
  TaskLevel,
} from '../types/study';

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

export const TASK_LEVEL_LABELS: Record<TaskLevel, string> = {
  1: 'Level 1: Quick Revision',
  2: 'Level 2: Practice / Assignment',
  3: 'Level 3: Deep Study / Hard Topic',
};

export const TASK_LEVEL_SHORT: Record<TaskLevel, string> = {
  1: 'L1 · Quick Revision',
  2: 'L2 · Practice',
  3: 'L3 · Deep Study',
};

export const TASK_LEVEL_PILL: Record<TaskLevel, string> = {
  1: 'Level 1: Quick Revision',
  2: 'Level 2: Practice / Assignment',
  3: 'Level 3: Deep Study',
};

export const EXAM_TYPE_OPTIONS = [
  'Unit Test',
  'Periodic / Monthly Test',
  'Quarterly Exam',
  'Half-Yearly / Mid-Term Exam',
  'Pre-Board Exam',
  'Yearly / Annual / Final Exam',
  'Practical / Viva',
] as const;

export const OTHER_EXAM_TYPE_OPTION = 'Other / Custom';

export interface SubjectProgress {
  subjectId: string;
  subjectName: string;
  totalTopics: number;
  completedTopics: number;
  remainingTopics: number;
  totalChapters: number;
  completedChapters: number;
  remainingChapters: number;
  completedPercent: number;
  remainingPercent: number;
}

export interface OverallProgress {
  totalSubjects: number;
  totalChapters: number;
  completedChapters: number;
  remainingChapters: number;
  totalTopics: number;
  completedTopics: number;
  remainingTopics: number;
  completedPercent: number;
  remainingPercent: number;
}

export interface CountdownBreakdown {
  isPast: boolean;
  totalMinutes: number;
  days: number;
  hours: number;
  minutes: number;
}

export interface ImportantTopicEntry {
  topicId: string;
  topicTitle: string;
  topicPriority: Priority;
  topicStatus: SyllabusTopic['status'];
  topicCompleted: boolean;
  targetPeriod?: string;
  chapterId: string;
  chapterTitle: string;
  subjectId: string;
  subjectName: string;
  subjectColor: string;
}

/**
 * Calculates syllabus completion and remaining metrics for a single subject.
 * A chapter counts as completed when it has >= 1 topic and all its topics are completed.
 */
export function computeSubjectProgress(subject: Subject): SubjectProgress {
  let totalTopics = 0;
  let completedTopics = 0;
  let completedChapters = 0;

  for (const chapter of subject.chapters) {
    const chapTopics = chapter.topics.length;
    const chapCompleted = chapter.topics.filter((t) => t.completed).length;
    totalTopics += chapTopics;
    completedTopics += chapCompleted;
    if (chapTopics > 0 && chapCompleted === chapTopics) {
      completedChapters += 1;
    }
  }

  const totalChapters = subject.chapters.length;
  const remainingChapters = totalChapters - completedChapters;
  const remainingTopics = totalTopics - completedTopics;
  const completedPercent =
    totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);
  const remainingPercent = totalTopics === 0 ? 100 : 100 - completedPercent;

  return {
    subjectId: subject.id,
    subjectName: subject.name,
    totalTopics,
    completedTopics,
    remainingTopics,
    totalChapters,
    completedChapters,
    remainingChapters,
    completedPercent,
    remainingPercent,
  };
}

/**
 * Calculates aggregate syllabus progress across all subjects.
 */
export function computeOverallProgress(subjects: Subject[]): OverallProgress {
  let totalChapters = 0;
  let completedChapters = 0;
  let totalTopics = 0;
  let completedTopics = 0;

  for (const subject of subjects) {
    const sp = computeSubjectProgress(subject);
    totalChapters += sp.totalChapters;
    completedChapters += sp.completedChapters;
    totalTopics += sp.totalTopics;
    completedTopics += sp.completedTopics;
  }

  const remainingChapters = totalChapters - completedChapters;
  const remainingTopics = totalTopics - completedTopics;
  const completedPercent =
    totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);
  const remainingPercent = totalTopics === 0 ? 100 : 100 - completedPercent;

  return {
    totalSubjects: subjects.length,
    totalChapters,
    completedChapters,
    remainingChapters,
    totalTopics,
    completedTopics,
    remainingTopics,
    completedPercent,
    remainingPercent,
  };
}

export interface ExamSyllabusReadiness {
  subjectId: string;
  subjectName: string;
  subjectColor: string;
  completedPercent: number;
  completedTopics: number;
  totalTopics: number;
}

/**
 * Computes syllabus readiness % for an exam by matching its linked subjectId
 * or falling back to a case-insensitive subject name match.
 */
export function computeExamSyllabusReadiness(
  exam: Pick<ExamEntry, 'subjectId' | 'subjectName'>,
  subjects: Subject[]
): ExamSyllabusReadiness | null {
  const matched =
    (exam.subjectId && subjects.find((s) => s.id === exam.subjectId)) ||
    subjects.find(
      (s) => s.name.trim().toLowerCase() === exam.subjectName.trim().toLowerCase()
    );
  if (!matched) return null;

  const progress = computeSubjectProgress(matched);
  return {
    subjectId: matched.id,
    subjectName: matched.name,
    subjectColor: matched.color,
    completedPercent: progress.completedPercent,
    completedTopics: progress.completedTopics,
    totalTopics: progress.totalTopics,
  };
}

/**
 * Maps core Lavender & Violet (and legacy Warm & Cool) subject hex markers to
 * theme-adaptive CSS variables so bars, donuts, and chart lines stay legible
 * in both Light and Dark modes without mutating saved data.
 */
export function resolveSubjectDisplayColor(color: string): string {
  const normalized = color.trim().toLowerCase();
  if (normalized === '#7c5cfc' || normalized === '#1e3a5f') return 'var(--subj-violet)';
  if (normalized === '#4f46e5' || normalized === '#2e8b8b') return 'var(--subj-indigo)';
  if (normalized === '#db2777' || normalized === '#e07a5f') return 'var(--subj-rose)';
  if (normalized === '#d97706' || normalized === '#d99b26') return 'var(--subj-amber)';
  if (normalized === '#9333ea') return 'var(--subj-orchid)';
  if (normalized === '#6366f1') return 'var(--subj-periwinkle)';
  return color;
}

/**
 * Computes Days, Hours, and Minutes remaining until an exam date + time.
 */
export function computeExamCountdown(
  examDate: string,
  examTime: string,
  nowMs: number = Date.now()
): CountdownBreakdown {
  const normalizedTime = examTime && /^\d{2}:\d{2}$/.test(examTime) ? examTime : '09:00';
  const targetMs = new Date(`${examDate}T${normalizedTime}:00`).getTime();

  if (Number.isNaN(targetMs)) {
    return { isPast: true, totalMinutes: 0, days: 0, hours: 0, minutes: 0 };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { isPast: true, totalMinutes: 0, days: 0, hours: 0, minutes: 0 };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  return {
    isPast: false,
    totalMinutes,
    days,
    hours,
    minutes,
  };
}

/**
 * Formats an exam date string (YYYY-MM-DD) into a readable day + date label.
 */
export function formatExamDayDate(examDate: string): { dayName: string; formattedDate: string } {
  const parsed = new Date(`${examDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { dayName: 'TBD', formattedDate: examDate };
  }
  const dayName = parsed.toLocaleDateString('en-US', { weekday: 'long' });
  const formattedDate = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return { dayName, formattedDate };
}

/**
 * Sorts exams chronologically (nearest upcoming first, past exams at the end).
 */
export function sortExamsChronologically(
  exams: ExamEntry[],
  nowMs: number = Date.now()
): ExamEntry[] {
  return [...exams].sort((a, b) => {
    const timeA = new Date(`${a.examDate}T${a.examTime || '09:00'}:00`).getTime();
    const timeB = new Date(`${b.examDate}T${b.examTime || '09:00'}:00`).getTime();
    const pastA = timeA <= nowMs;
    const pastB = timeB <= nowMs;
    if (pastA !== pastB) {
      return pastA ? 1 : -1;
    }
    return timeA - timeB;
  });
}

/**
 * Classifies an examName into one of the standard EXAM_TYPE_OPTIONS or 'Other / Custom'.
 */
export function resolveExamTypeCategory(examName: string): string {
  const lower = examName.trim().toLowerCase();
  if (!lower) return OTHER_EXAM_TYPE_OPTION;

  for (const option of EXAM_TYPE_OPTIONS) {
    if (lower === option.toLowerCase()) return option;
  }
  if (lower.includes('unit test')) return 'Unit Test';
  if (lower.includes('periodic') || lower.includes('monthly')) return 'Periodic / Monthly Test';
  if (lower.includes('quarterly')) return 'Quarterly Exam';
  if (lower.includes('half-yearly') || lower.includes('mid-term') || lower.includes('midterm')) {
    return 'Half-Yearly / Mid-Term Exam';
  }
  if (lower.includes('pre-board') || lower.includes('preboard')) return 'Pre-Board Exam';
  if (lower.includes('yearly') || lower.includes('annual') || lower.includes('final')) {
    return 'Yearly / Annual / Final Exam';
  }
  if (lower.includes('practical') || lower.includes('viva')) return 'Practical / Viva';
  return OTHER_EXAM_TYPE_OPTION;
}

/**
 * Checks whether an exam matches the active exam-type filter in the Datesheet view.
 */
export function matchesExamTypeFilter(examName: string, activeFilter: string): boolean {
  if (activeFilter === 'All') return true;
  return resolveExamTypeCategory(examName) === activeFilter;
}

export interface CalendarDayCell {
  dateString: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Formats local Date or timestamp into YYYY-MM-DD.
 */
export function formatYyyyMmDd(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getTodayDateString(nowMs: number = Date.now()): string {
  return formatYyyyMmDd(new Date(nowMs));
}

/**
 * Builds a 42-cell (6 weeks x 7 days, Sunday-start) calendar grid for a given year and 0-based month.
 */
export function buildCalendarMonthGrid(year: number, monthIndex: number): CalendarDayCell[] {
  const firstDayOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sunday
  const gridStartDate = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStartDate.getFullYear(),
      gridStartDate.getMonth(),
      gridStartDate.getDate() + i
    );
    cells.push({
      dateString: formatYyyyMmDd(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth:
        cellDate.getFullYear() === year && cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

/**
 * Generic array reorder helper that moves an item from fromIndex to toIndex
 * and normalizes the `order` property if items are orderable objects.
 */
export function reorderByIndex<T extends { order: number }>(
  items: T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy.map((item, idx) => ({ ...item, order: idx }));
}

export type TaskSortBy = 'custom' | 'priority' | 'level' | 'dueDate';

export interface TaskFilterOptions {
  priority: Priority | 'All';
  level: TaskLevel | 'All';
  status: 'All' | 'Pending' | 'Completed';
  search: string;
  sortBy: TaskSortBy;
}

/**
 * Filters and sorts tasks cleanly without mutating the source array.
 */
export function filterAndSortTasks(
  tasks: StudyTask[],
  options: TaskFilterOptions
): StudyTask[] {
  const query = options.search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (options.priority !== 'All' && task.priority !== options.priority) return false;
    if (options.level !== 'All' && task.level !== options.level) return false;
    if (options.status === 'Pending' && task.completed) return false;
    if (options.status === 'Completed' && !task.completed) return false;
    if (
      query &&
      !task.title.toLowerCase().includes(query) &&
      !(task.notes || '').toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (options.sortBy === 'priority') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
    } else if (options.sortBy === 'level') {
      const diff = b.level - a.level;
      if (diff !== 0) return diff;
    } else if (options.sortBy === 'dueDate') {
      const dateA = a.dueDate || '9999-12-31';
      const dateB = b.dueDate || '9999-12-31';
      if (dateA !== dateB) return dateA.localeCompare(dateB);
    }
    return a.order - b.order;
  });
}

/**
 * Sorts chapters or topics by custom order or priority (High -> Medium -> Low).
 */
export function sortSyllabusItems<T extends { priority: Priority; order: number }>(
  items: T[],
  mode: 'custom' | 'priority-desc' | 'priority-asc'
): T[] {
  return [...items].sort((a, b) => {
    if (mode === 'priority-desc') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
    } else if (mode === 'priority-asc') {
      const diff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (diff !== 0) return diff;
    }
    return a.order - b.order;
  });
}

/**
 * Extracts all highlighted ("Important Topic") entries with their exact parent chapter and subject.
 */
export function collectImportantTopics(
  subjects: Subject[],
  subjectIdFilter?: string
): ImportantTopicEntry[] {
  const orderedSubjects = [...subjects].sort((a, b) => a.order - b.order);
  const results: ImportantTopicEntry[] = [];

  for (const subject of orderedSubjects) {
    if (subjectIdFilter && subject.id !== subjectIdFilter) continue;

    const orderedChapters = [...subject.chapters].sort((a, b) => a.order - b.order);
    for (const chapter of orderedChapters) {
      const orderedTopics = [...chapter.topics].sort((a, b) => a.order - b.order);
      for (const topic of orderedTopics) {
        if (topic.isImportant) {
          results.push({
            topicId: topic.id,
            topicTitle: topic.title,
            topicPriority: topic.priority,
            topicStatus: topic.status,
            topicCompleted: topic.completed,
            targetPeriod: topic.targetPeriod,
            chapterId: chapter.id,
            chapterTitle: chapter.title,
            subjectId: subject.id,
            subjectName: subject.name,
            subjectColor: subject.color,
          });
        }
      }
    }
  }

  return results;
}

/**
 * Formats a short ordinal prefix (e.g., 1st, 2nd, 3rd, 4th).
 */
export function formatOrdinalShort(zeroBasedIndex: number): string {
  const n = zeroBasedIndex + 1;
  const mod100 = n % 100;
  let suffix = 'th';
  if (mod100 < 11 || mod100 > 13) {
    if (n % 10 === 1) suffix = 'st';
    else if (n % 10 === 2) suffix = 'nd';
    else if (n % 10 === 3) suffix = 'rd';
  }
  return `${n}${suffix}`;
}

/**
 * Formats an ordinal study rank (e.g., 1st Priority Subject, 2nd Priority Subject).
 */
export function formatStudySequenceRank(zeroBasedIndex: number): string {
  return `${formatOrdinalShort(zeroBasedIndex)} Priority Subject`;
}

/**
 * Validates and normalizes an imported JSON backup payload.
 * Returns null if the structure is invalid.
 */
export function parseWorkspaceBackup(rawJson: string): StudyLabsWorkspace | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<StudyLabsWorkspace>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.exams)) {
      return null;
    }

    const validPriorities = new Set<Priority>(['High', 'Medium', 'Low']);

    const tasks: StudyTask[] = parsed.tasks.map((t, idx) => ({
      id: typeof t.id === 'string' && t.id ? t.id : `task-import-${idx}`,
      title: typeof t.title === 'string' ? t.title : 'Untitled Task',
      notes: typeof t.notes === 'string' ? t.notes : '',
      subjectId: typeof t.subjectId === 'string' ? t.subjectId : undefined,
      priority: validPriorities.has(t.priority) ? t.priority : 'Medium',
      level: t.level === 1 || t.level === 2 || t.level === 3 ? t.level : 2,
      completed: Boolean(t.completed),
      dueDate: typeof t.dueDate === 'string' ? t.dueDate : undefined,
      order: typeof t.order === 'number' ? t.order : idx,
      createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
    }));

    const subjects: Subject[] = parsed.subjects.map((s, sIdx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `subj-import-${sIdx}`,
      name: typeof s.name === 'string' ? s.name : 'Untitled Subject',
      code: typeof s.code === 'string' ? s.code : '',
      color: typeof s.color === 'string' ? s.color : '#7C5CFC',
      order: typeof s.order === 'number' ? s.order : sIdx,
      chapters: Array.isArray(s.chapters)
        ? s.chapters.map((c: SyllabusChapter, cIdx: number) => ({
            id: typeof c.id === 'string' && c.id ? c.id : `chap-import-${sIdx}-${cIdx}`,
            title: typeof c.title === 'string' ? c.title : 'Untitled Chapter',
            priority: validPriorities.has(c.priority) ? c.priority : 'Medium',
            order: typeof c.order === 'number' ? c.order : cIdx,
            topics: Array.isArray(c.topics)
              ? c.topics.map((tp: SyllabusTopic, tIdx: number) => {
                  const completed = Boolean(tp.completed);
                  const status =
                    tp.status === 'Not Started' ||
                    tp.status === 'In Progress' ||
                    tp.status === 'Completed'
                      ? tp.status
                      : completed
                        ? 'Completed'
                        : 'Not Started';
                  return {
                    id: typeof tp.id === 'string' && tp.id ? tp.id : `topic-import-${sIdx}-${cIdx}-${tIdx}`,
                    title: typeof tp.title === 'string' ? tp.title : 'Untitled Topic',
                    priority: validPriorities.has(tp.priority) ? tp.priority : 'Medium',
                    status,
                    completed,
                    targetPeriod: typeof tp.targetPeriod === 'string' ? tp.targetPeriod : '',
                    isImportant: Boolean(tp.isImportant),
                    order: typeof tp.order === 'number' ? tp.order : tIdx,
                  };
                })
              : [],
          }))
        : [],
    }));

    const exams: ExamEntry[] = parsed.exams.map((e, idx) => ({
      id: typeof e.id === 'string' && e.id ? e.id : `exam-import-${idx}`,
      subjectId: typeof e.subjectId === 'string' ? e.subjectId : undefined,
      subjectName: typeof e.subjectName === 'string' ? e.subjectName : 'Subject Exam',
      examName: typeof e.examName === 'string' ? e.examName : 'Exam',
      examDate: typeof e.examDate === 'string' ? e.examDate : '2027-01-15',
      examTime: typeof e.examTime === 'string' ? e.examTime : '09:00',
      shiftLabel: typeof e.shiftLabel === 'string' ? e.shiftLabel : '',
      syllabusScope: typeof e.syllabusScope === 'string' ? e.syllabusScope : '',
      room: typeof e.room === 'string' ? e.room : '',
    }));

    const scores: ExamScoreEntry[] = Array.isArray(parsed.scores)
      ? parsed.scores.map((sc, idx) => {
          const maxMarks =
            typeof sc.maxMarks === 'number' && Number.isFinite(sc.maxMarks) && sc.maxMarks > 0
              ? sc.maxMarks
              : 100;
          const rawScored =
            typeof sc.marksScored === 'number' && Number.isFinite(sc.marksScored)
              ? sc.marksScored
              : 0;
          return {
            id: typeof sc.id === 'string' && sc.id ? sc.id : `score-import-${idx}`,
            category: sc.category === 'Datesheet Exam' ? 'Datesheet Exam' : 'Mock Test',
            linkedExamId: typeof sc.linkedExamId === 'string' ? sc.linkedExamId : undefined,
            subjectId: typeof sc.subjectId === 'string' ? sc.subjectId : undefined,
            subjectName: typeof sc.subjectName === 'string' ? sc.subjectName : 'General',
            examName: typeof sc.examName === 'string' ? sc.examName : 'Practice Test',
            examType: typeof sc.examType === 'string' ? sc.examType : 'Mock Test',
            testDate: typeof sc.testDate === 'string' ? sc.testDate : '2026-12-01',
            marksScored: Math.max(0, Math.min(maxMarks, rawScored)),
            maxMarks,
            mistakeAnalysis:
              typeof sc.mistakeAnalysis === 'string' ? sc.mistakeAnalysis : '',
            createdAt:
              typeof sc.createdAt === 'string' ? sc.createdAt : new Date().toISOString(),
          };
        })
      : [];

    const studyLog: Record<string, StudyActivityDay> = {};
    if (parsed.studyLog && typeof parsed.studyLog === 'object' && !Array.isArray(parsed.studyLog)) {
      for (const [dateKey, dayVal] of Object.entries(parsed.studyLog)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !dayVal || typeof dayVal !== 'object') {
          continue;
        }
        const raw = dayVal as Partial<StudyActivityDay>;
        studyLog[dateKey] = {
          date: dateKey,
          manualCheckIn: Boolean(raw.manualCheckIn),
          completedTasks: Array.isArray(raw.completedTasks)
            ? raw.completedTasks.filter((x): x is string => typeof x === 'string')
            : [],
          completedTopics: Array.isArray(raw.completedTopics)
            ? raw.completedTopics.filter((x): x is string => typeof x === 'string')
            : [],
          loggedScores: Array.isArray(raw.loggedScores)
            ? raw.loggedScores.filter((x): x is string => typeof x === 'string')
            : [],
        };
      }
    }

    const rawGoal = parsed.weeklyStudyGoalDays;
    const weeklyStudyGoalDays =
      typeof rawGoal === 'number' && Number.isFinite(rawGoal)
        ? Math.max(1, Math.min(7, Math.round(rawGoal)))
        : 5;

    const theme = parsed.preferences?.theme === 'dark' ? 'dark' : 'light';
    const validAccents = new Set(['cobalt', 'emerald', 'indigo', 'amber', 'rose']);
    const accent =
      parsed.preferences?.accent && validAccents.has(parsed.preferences.accent)
        ? parsed.preferences.accent
        : 'cobalt';

    return {
      version: 1,
      tasks,
      subjects,
      exams,
      scores,
      studyLog,
      weeklyStudyGoalDays,
      preferences: {
        theme,
        accent,
        sidebarCollapsed: Boolean(parsed.preferences?.sidebarCollapsed),
      },
      hasSampleData: Boolean(parsed.hasSampleData),
    };
  } catch {
    return null;
  }
}
