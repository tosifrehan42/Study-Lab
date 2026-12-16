import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamScoreEntry, StudyActivityDay } from '../types/study';
import {
  computeMarksSummary,
  computeScorePercentage,
  computeStreakStats,
  computeWeeklyGoalProgress,
  countActiveDaysInMonth,
  filterScoresForTable,
  filterScoresForTrendChart,
  getCurrentWeekActivityDays,
  getDayActivityLabels,
  getDayIntensityLevel,
  recordStudyActivity,
  toggleManualStudyCheckIn,
} from './marksAndStreakLogic';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { getTodayDateString, parseWorkspaceBackup } from './studyLogic';

const SAMPLE_SCORES: ExamScoreEntry[] = [
  {
    id: 's1',
    category: 'Mock Test',
    subjectName: 'Mathematics',
    examName: 'Mock 1',
    examType: 'Mock Test',
    testDate: '2026-12-01',
    marksScored: 40,
    maxMarks: 50,
    mistakeAnalysis: 'Chain rule slip',
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 's2',
    category: 'Datesheet Exam',
    subjectName: 'Mathematics',
    examName: 'Unit Test',
    examType: 'Unit Test',
    testDate: '2026-12-10',
    marksScored: 90,
    maxMarks: 100,
    mistakeAnalysis: 'Clean proof',
    createdAt: '2026-12-10T10:00:00Z',
  },
  {
    id: 's3',
    category: 'Mock Test',
    subjectName: 'Physics',
    examName: 'Optics Mock',
    examType: 'Mock Test',
    testDate: '2026-12-08',
    marksScored: 31,
    maxMarks: 50,
    mistakeAnalysis: 'Sign convention error',
    createdAt: '2026-12-08T10:00:00Z',
  },
];

test('computeScorePercentage handles exact, decimal, zero, and boundary inputs', () => {
  assert.equal(computeScorePercentage(44, 50), 88);
  assert.equal(computeScorePercentage(35, 40), 87.5);
  assert.equal(computeScorePercentage(120, 100), 100);
  assert.equal(computeScorePercentage(10, 0), 0);
});

test('computeMarksSummary calculates overall average, best subject, and subject needing improvement', () => {
  const empty = computeMarksSummary([]);
  assert.equal(empty.totalTests, 0);
  assert.equal(empty.overallAveragePercent, null);
  assert.equal(empty.bestSubject, null);
  assert.equal(empty.needsImprovementSubject, null);

  const summary = computeMarksSummary(SAMPLE_SCORES);
  // 80%, 90%, 62% -> avg = 77.3%
  assert.equal(summary.totalTests, 3);
  assert.equal(summary.overallAveragePercent, 77.3);
  assert.equal(summary.bestSubject?.subjectName, 'Mathematics');
  assert.equal(summary.bestSubject?.averagePercent, 85);
  assert.equal(summary.needsImprovementSubject?.subjectName, 'Physics');
  assert.equal(summary.needsImprovementSubject?.averagePercent, 62);
});

test('filterScoresForTable and filterScoresForTrendChart order and filter accurately', () => {
  const tableRows = filterScoresForTable(SAMPLE_SCORES, {
    subjectName: 'All',
    category: 'All',
    search: 'chain',
  });
  assert.equal(tableRows.length, 1);
  assert.equal(tableRows[0].id, 's1');

  const mathTrend = filterScoresForTrendChart(SAMPLE_SCORES, 'Mathematics', 'All');
  assert.deepEqual(
    mathTrend.map((r) => r.id),
    ['s1', 's2']
  );
});

test('recordStudyActivity and toggleManualStudyCheckIn track daily actions without duplicates', () => {
  let log: Record<string, StudyActivityDay> = {};
  log = recordStudyActivity(log, '2026-12-14', { type: 'task', label: 'Solve integrals' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'task', label: 'Solve integrals' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'topic', label: 'Math: Limits' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'score', label: 'Math Mock (90%)' });

  assert.equal(log['2026-12-14'].completedTasks.length, 1);
  assert.equal(log['2026-12-14'].completedTopics.length, 1);
  assert.equal(log['2026-12-14'].loggedScores.length, 1);
  assert.equal(getDayIntensityLevel(log['2026-12-14']), 3);

  log = toggleManualStudyCheckIn(log, '2026-12-14');
  assert.equal(log['2026-12-14'].manualCheckIn, true);
  assert.equal(getDayIntensityLevel(log['2026-12-14']), 3);

  // Removing manual check-in on an otherwise empty day cleans the key
  log = toggleManualStudyCheckIn(log, '2026-12-15');
  assert.equal(log['2026-12-15'].manualCheckIn, true);
  log = toggleManualStudyCheckIn(log, '2026-12-15');
  assert.equal(log['2026-12-15'], undefined);
});

test('computeStreakStats and computeWeeklyGoalProgress handle active streaks, yesterday grace, and month counts', () => {
  let log: Record<string, StudyActivityDay> = {};
  // Older 4-day streak Dec 1..4
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
    log = recordStudyActivity(log, d, { type: 'manual' });
  }
  // Current 2-day streak ending yesterday (Dec 12, Dec 13), today is Mon Dec 14
  log = recordStudyActivity(log, '2026-12-12', { type: 'manual' });
  log = recordStudyActivity(log, '2026-12-13', { type: 'task', label: 'Optics drill' });

  const statsBeforeToday = computeStreakStats(log, '2026-12-14');
  assert.equal(statsBeforeToday.currentStreak, 2);
  assert.equal(statsBeforeToday.longestStreak, 4);
  assert.equal(statsBeforeToday.studiedToday, false);

  // Logging today bumps currentStreak to 3
  log = recordStudyActivity(log, '2026-12-14', { type: 'score', label: 'Physics Mock (82%)' });
  const statsAfterToday = computeStreakStats(log, '2026-12-14');
  assert.equal(statsAfterToday.currentStreak, 3);
  assert.equal(statsAfterToday.longestStreak, 4);
  assert.equal(statsAfterToday.studiedToday, true);

  // Sun Dec 13 and Mon Dec 14 are both in the Sunday-start week of Dec 14
  const weekly = computeWeeklyGoalProgress(log, 5, '2026-12-14');
  assert.equal(weekly.weekStartDate, '2026-12-13');
  assert.equal(weekly.weekEndDate, '2026-12-19');
  assert.equal(weekly.activeDaysThisWeek, 2);
  assert.equal(weekly.percent, 40);

  assert.equal(countActiveDaysInMonth(log, 2026, 11), 7);
});

test('parseWorkspaceBackup preserves legacy backups without scores/studyLog and restores new fields', () => {
  const legacyJson = JSON.stringify({
    version: 1,
    tasks: [],
    subjects: [],
    exams: [],
    preferences: { theme: 'dark', accent: 'emerald', sidebarCollapsed: false },
    hasSampleData: false,
  });
  const parsedLegacy = parseWorkspaceBackup(legacyJson);
  assert.ok(parsedLegacy);
  assert.deepEqual(parsedLegacy.scores, []);
  assert.deepEqual(parsedLegacy.studyLog, {});
  assert.equal(parsedLegacy.weeklyStudyGoalDays, 5);
});

test('getCurrentWeekActivityDays returns Sunday-Saturday strip and getDayActivityLabels formats items', () => {
  let log: Record<string, StudyActivityDay> = {};
  log = recordStudyActivity(log, '2026-12-13', { type: 'manual' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'task', label: 'Solve calculus set' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'topic', label: 'Gauss Law' });
  log = recordStudyActivity(log, '2026-12-14', { type: 'score', label: 'Mock #1 (88%)' });

  // 2026-12-16 is a Wednesday -> week is Sun 2026-12-13 .. Sat 2026-12-19
  const strip = getCurrentWeekActivityDays(log, '2026-12-16');
  assert.equal(strip.length, 7);
  assert.equal(strip[0].date, '2026-12-13');
  assert.equal(strip[0].shortLabel, 'Su');
  assert.equal(strip[0].studied, true);
  assert.equal(strip[0].isFuture, false);
  assert.equal(strip[1].date, '2026-12-14');
  assert.equal(strip[1].count, 3);
  assert.equal(strip[1].level, 3);
  assert.equal(strip[2].studied, false);
  assert.equal(strip[3].date, '2026-12-16');
  assert.equal(strip[3].isToday, true);
  assert.equal(strip[3].isFuture, false);
  assert.equal(strip[4].isFuture, true);
  assert.equal(strip[6].shortLabel, 'Sa');

  assert.deepEqual(getDayActivityLabels(undefined), []);
  assert.deepEqual(getDayActivityLabels(log['2026-12-13']), ['Daily study check-in']);
  assert.deepEqual(getDayActivityLabels(log['2026-12-14']), [
    'Task: Solve calculus set',
    'Topic: Gauss Law',
    'Score: Mock #1 (88%)',
  ]);
});

test('createSampleWorkspace provides 4 subjects, 5 tasks, 4 exams, 5 scores, and a 14-day active streak', () => {
  const sample = createSampleWorkspace();
  assert.equal(sample.subjects.length, 4);
  assert.equal(sample.tasks.length, 5);
  assert.equal(sample.exams.length, 4);
  assert.equal(sample.scores.length, 5);
  assert.equal(
    sample.subjects.some((s) => s.name === 'Organic Chemistry'),
    true
  );
  assert.equal(
    sample.scores.some((s) => s.examType === 'Practice Paper'),
    true
  );
  assert.equal(
    sample.exams.some((e) => e.examName === 'Practical / Viva'),
    true
  );

  const streak = computeStreakStats(sample.studyLog, getTodayDateString());
  assert.equal(streak.currentStreak, 14);
  assert.equal(streak.longestStreak, 14);
  assert.equal(streak.studiedToday, false);

  const summary = computeMarksSummary(sample.scores);
  assert.equal(summary.overallAveragePercent, 79.2);
  assert.equal(summary.bestSubject?.subjectName, 'Applied Mathematics');
  assert.equal(summary.needsImprovementSubject?.subjectName, 'Physics & Electromagnetism');
});

