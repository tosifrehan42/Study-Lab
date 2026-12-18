import type {
  ExamScoreEntry,
  ScoreCategory,
  StudyActivityDay,
} from '../types/study';
import { formatYyyyMmDd } from './studyLogic';

export interface SubjectScoreSummary {
  subjectName: string;
  averagePercent: number;
  testCount: number;
  totalScored: number;
  totalMax: number;
}

export interface MarksAnalyticsSummary {
  totalTests: number;
  overallAveragePercent: number | null;
  bestSubject: SubjectScoreSummary | null;
  needsImprovementSubject: SubjectScoreSummary | null;
  subjectAverages: SubjectScoreSummary[];
}

export interface ScoreFilterOptions {
  subjectName: string; // 'All' or exact subject name
  category: ScoreCategory | 'All';
  search: string;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  studiedToday: boolean;
  totalActiveDays: number;
}

export interface WeeklyGoalProgress {
  activeDaysThisWeek: number;
  goalDays: number;
  percent: number;
  weekStartDate: string;
  weekEndDate: string;
}

export type StudyActivityEvent =
  | { type: 'manual' }
  | { type: 'task'; label: string }
  | { type: 'topic'; label: string }
  | { type: 'score'; label: string };

/**
 * Calculates percentage (0–100) rounded cleanly to 1 decimal place.
 */
export function computeScorePercentage(marksScored: number, maxMarks: number): number {
  if (!Number.isFinite(marksScored) || !Number.isFinite(maxMarks) || maxMarks <= 0) {
    return 0;
  }
  const raw = (marksScored / maxMarks) * 100;
  const clamped = Math.max(0, Math.min(100, raw));
  return Math.round(clamped * 10) / 10;
}

/**
 * Summarizes overall average %, best subject, and subject needing improvement.
 */
export function computeMarksSummary(scores: ExamScoreEntry[]): MarksAnalyticsSummary {
  if (scores.length === 0) {
    return {
      totalTests: 0,
      overallAveragePercent: null,
      bestSubject: null,
      needsImprovementSubject: null,
      subjectAverages: [],
    };
  }

  let percentSum = 0;
  const bySubject = new Map<
    string,
    {
      subjectName: string;
      percentSum: number;
      testCount: number;
      totalScored: number;
      totalMax: number;
    }
  >();

  for (const entry of scores) {
    const pct = computeScorePercentage(entry.marksScored, entry.maxMarks);
    percentSum += pct;

    const key = entry.subjectName.trim() || 'General';
    const existing = bySubject.get(key);
    if (existing) {
      existing.percentSum += pct;
      existing.testCount += 1;
      existing.totalScored += entry.marksScored;
      existing.totalMax += entry.maxMarks;
    } else {
      bySubject.set(key, {
        subjectName: key,
        percentSum: pct,
        testCount: 1,
        totalScored: entry.marksScored,
        totalMax: entry.maxMarks,
      });
    }
  }

  const subjectAverages: SubjectScoreSummary[] = Array.from(bySubject.values())
    .map((item) => ({
      subjectName: item.subjectName,
      averagePercent: Math.round((item.percentSum / item.testCount) * 10) / 10,
      testCount: item.testCount,
      totalScored: item.totalScored,
      totalMax: item.totalMax,
    }))
    .sort((a, b) => {
      if (b.averagePercent !== a.averagePercent) {
        return b.averagePercent - a.averagePercent;
      }
      if (b.testCount !== a.testCount) {
        return b.testCount - a.testCount;
      }
      return a.subjectName.localeCompare(b.subjectName);
    });

  const overallAveragePercent = Math.round((percentSum / scores.length) * 10) / 10;
  const bestSubject = subjectAverages[0] ?? null;
  const needsImprovementSubject =
    subjectAverages.length >= 2 ? subjectAverages[subjectAverages.length - 1] : null;

  return {
    totalTests: scores.length,
    overallAveragePercent,
    bestSubject,
    needsImprovementSubject,
    subjectAverages,
  };
}

/**
 * Filters score entries and orders newest testDate first for the history table.
 */
export function filterScoresForTable(
  scores: ExamScoreEntry[],
  options: ScoreFilterOptions
): ExamScoreEntry[] {
  const q = options.search.trim().toLowerCase();
  return scores
    .filter((entry) => {
      if (options.subjectName !== 'All' && entry.subjectName !== options.subjectName) {
        return false;
      }
      if (options.category !== 'All' && entry.category !== options.category) {
        return false;
      }
      if (
        q &&
        !entry.subjectName.toLowerCase().includes(q) &&
        !entry.examName.toLowerCase().includes(q) &&
        !entry.examType.toLowerCase().includes(q) &&
        !entry.mistakeAnalysis.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.testDate.localeCompare(a.testDate);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

/**
 * Filters score entries and orders oldest testDate first for the Score Trend Chart.
 */
export function filterScoresForTrendChart(
  scores: ExamScoreEntry[],
  subjectName: string,
  category: ScoreCategory | 'All' = 'All'
): ExamScoreEntry[] {
  return scores
    .filter((entry) => {
      if (subjectName !== 'All' && entry.subjectName !== subjectName) return false;
      if (category !== 'All' && entry.category !== category) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCmp = a.testDate.localeCompare(b.testDate);
      if (dateCmp !== 0) return dateCmp;
      return a.createdAt.localeCompare(b.createdAt);
    });
}

function createEmptyActivityDay(date: string): StudyActivityDay {
  return {
    date,
    manualCheckIn: false,
    completedTasks: [],
    completedTopics: [],
    loggedScores: [],
  };
}

export function getDayActivityCount(day?: StudyActivityDay): number {
  if (!day) return 0;
  return (
    (day.manualCheckIn ? 1 : 0) +
    day.completedTasks.length +
    day.completedTopics.length +
    day.loggedScores.length
  );
}

export function isDayStudied(day?: StudyActivityDay): boolean {
  return getDayActivityCount(day) > 0;
}

/**
 * Maps study action volume to 0–4 intensity buckets for calendar coloring.
 */
export function getDayIntensityLevel(day?: StudyActivityDay): 0 | 1 | 2 | 3 | 4 {
  const count = getDayActivityCount(day);
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

/**
 * Purely records a completed task, completed topic, logged score, or manual check-in on a date.
 */
export function recordStudyActivity(
  studyLog: Record<string, StudyActivityDay>,
  dateString: string,
  event: StudyActivityEvent
): Record<string, StudyActivityDay> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return studyLog;

  const existing = studyLog[dateString] ?? createEmptyActivityDay(dateString);
  const nextDay: StudyActivityDay = {
    date: dateString,
    manualCheckIn: existing.manualCheckIn,
    completedTasks: [...existing.completedTasks],
    completedTopics: [...existing.completedTopics],
    loggedScores: [...existing.loggedScores],
  };

  if (event.type === 'manual') {
    nextDay.manualCheckIn = true;
  } else if (event.type === 'task') {
    const label = event.label.trim();
    if (label && !nextDay.completedTasks.includes(label)) {
      nextDay.completedTasks.push(label);
    }
  } else if (event.type === 'topic') {
    const label = event.label.trim();
    if (label && !nextDay.completedTopics.includes(label)) {
      nextDay.completedTopics.push(label);
    }
  } else if (event.type === 'score') {
    const label = event.label.trim();
    if (label) {
      nextDay.loggedScores.push(label);
    }
  }

  return {
    ...studyLog,
    [dateString]: nextDay,
  };
}

/**
 * Adds or removes manual check-in for a date cleanly.
 */
export function toggleManualStudyCheckIn(
  studyLog: Record<string, StudyActivityDay>,
  dateString: string
): Record<string, StudyActivityDay> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return studyLog;
  const existing = studyLog[dateString] ?? createEmptyActivityDay(dateString);
  const nextManual = !existing.manualCheckIn;
  const nextDay: StudyActivityDay = {
    ...existing,
    manualCheckIn: nextManual,
  };

  if (getDayActivityCount(nextDay) === 0) {
    const copy = { ...studyLog };
    delete copy[dateString];
    return copy;
  }

  return {
    ...studyLog,
    [dateString]: nextDay,
  };
}

function shiftDateString(dateString: string, deltaDays: number): string {
  const [y, m, d] = dateString.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return formatYyyyMmDd(dt);
}

function parseLocalDateEpochDays(dateString: string): number {
  const [y, m, d] = dateString.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Computes Current Streak (active today OR continuing from yesterday if today not yet logged),
 * Longest Streak across history, and total active days.
 */
export function computeStreakStats(
  studyLog: Record<string, StudyActivityDay>,
  todayStr: string
): StreakStats {
  const activeDates = Object.keys(studyLog)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayStr && isDayStudied(studyLog[d]))
    .sort();

  const activeSet = new Set(activeDates);
  const studiedToday = activeSet.has(todayStr);

  // Current streak: start from today if active, otherwise from yesterday if active
  const yesterdayStr = shiftDateString(todayStr, -1);
  let currentStreak = 0;
  let cursor = studiedToday ? todayStr : activeSet.has(yesterdayStr) ? yesterdayStr : '';

  while (cursor && activeSet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateString(cursor, -1);
  }

  // Longest streak across all sorted active dates
  let longestStreak = 0;
  let running = 0;
  let prevEpochDay: number | null = null;

  for (const dateStr of activeDates) {
    const epochDay = parseLocalDateEpochDays(dateStr);
    if (prevEpochDay !== null && epochDay - prevEpochDay === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) {
      longestStreak = running;
    }
    prevEpochDay = epochDay;
  }

  return {
    currentStreak,
    longestStreak,
    studiedToday,
    totalActiveDays: activeDates.length,
  };
}

/**
 * Computes Weekly Study Goal progress for the current Sunday–Saturday week.
 */
export function computeWeeklyGoalProgress(
  studyLog: Record<string, StudyActivityDay>,
  weeklyGoalDays: number,
  todayStr: string
): WeeklyGoalProgress {
  const safeGoal = Math.max(1, Math.min(7, Math.round(weeklyGoalDays || 5)));
  const [y, m, d] = todayStr.split('-').map(Number);
  const todayDate = new Date(y, m - 1, d);
  const weekday = todayDate.getDay(); // 0 = Sun ... 6 = Sat

  const weekStart = new Date(y, m - 1, d - weekday);
  const weekEnd = new Date(y, m - 1, d + (6 - weekday));
  const weekStartDate = formatYyyyMmDd(weekStart);
  const weekEndDate = formatYyyyMmDd(weekEnd);

  let activeDaysThisWeek = 0;
  for (let offset = 0; offset < 7; offset++) {
    const dayStr = shiftDateString(weekStartDate, offset);
    if (isDayStudied(studyLog[dayStr])) {
      activeDaysThisWeek += 1;
    }
  }

  const percent = Math.min(100, Math.round((activeDaysThisWeek / safeGoal) * 100));

  return {
    activeDaysThisWeek,
    goalDays: safeGoal,
    percent,
    weekStartDate,
    weekEndDate,
  };
}

export interface WeekActivityDay {
  date: string; // YYYY-MM-DD
  shortLabel: string; // Su..Sa
  dayNumber: number;
  studied: boolean;
  isToday: boolean;
  isFuture: boolean;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const WEEK_SHORT_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

/**
 * Returns the 7 days (Sunday–Saturday) containing todayStr with study activity metadata.
 */
export function getCurrentWeekActivityDays(
  studyLog: Record<string, StudyActivityDay>,
  todayStr: string
): WeekActivityDay[] {
  const [y, m, d] = todayStr.split('-').map(Number);
  const todayDate = new Date(y, m - 1, d);
  const weekday = todayDate.getDay();
  const weekStartDate = formatYyyyMmDd(new Date(y, m - 1, d - weekday));

  const days: WeekActivityDay[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = shiftDateString(weekStartDate, offset);
    const entry = studyLog[date];
    const count = getDayActivityCount(entry);
    days.push({
      date,
      shortLabel: WEEK_SHORT_LABELS[offset],
      dayNumber: Number(date.slice(8, 10)),
      studied: count > 0,
      isToday: date === todayStr,
      isFuture: date > todayStr,
      count,
      level: getDayIntensityLevel(entry),
    });
  }
  return days;
}

/**
 * Collects concise human-readable activity labels for a single day (used in tooltips/readouts).
 */
export function getDayActivityLabels(day?: StudyActivityDay): string[] {
  if (!day) return [];
  const labels: string[] = [];
  if (day.manualCheckIn) labels.push('Daily study check-in');
  for (const task of day.completedTasks) labels.push(`Task: ${task}`);
  for (const topic of day.completedTopics) labels.push(`Topic: ${topic}`);
  for (const score of day.loggedScores) labels.push(`Score: ${score}`);
  return labels;
}

/**
 * Counts studied days in a specific calendar month (0-based monthIndex).
 */
export function countActiveDaysInMonth(
  studyLog: Record<string, StudyActivityDay>,
  year: number,
  monthIndex: number
): number {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  return Object.keys(studyLog).filter(
    (dateStr) => dateStr.startsWith(prefix) && isDayStudied(studyLog[dateStr])
  ).length;
}
