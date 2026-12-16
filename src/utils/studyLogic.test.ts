import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonthGrid,
  collectImportantTopics,
  computeExamCountdown,
  computeExamSyllabusReadiness,
  computeOverallProgress,
  computeSubjectProgress,
  filterAndSortTasks,
  formatOrdinalShort,
  formatStudySequenceRank,
  matchesExamTypeFilter,
  OTHER_EXAM_TYPE_OPTION,
  parseWorkspaceBackup,
  reorderByIndex,
  resolveExamTypeCategory,
  resolveSubjectDisplayColor,
  sortExamsChronologically,
  sortSyllabusItems,
} from './studyLogic';
import type { ExamEntry, StudyTask, Subject } from '../types/study';

const sampleSubjects: Subject[] = [
  {
    id: 'sub-math',
    name: 'Mathematics',
    color: '#2563eb',
    order: 0,
    chapters: [
      {
        id: 'ch-1',
        title: 'Differential Calculus',
        priority: 'High',
        order: 0,
        topics: [
          {
            id: 'tp-1',
            title: 'Limits & Continuity',
            priority: 'High',
            status: 'Completed',
            completed: true,
            isImportant: true,
            order: 0,
          },
          {
            id: 'tp-2',
            title: 'Chain Rule & Implicit Differentiation',
            priority: 'Medium',
            status: 'In Progress',
            completed: false,
            isImportant: false,
            order: 1,
          },
        ],
      },
      {
        id: 'ch-2',
        title: 'Linear Algebra',
        priority: 'Medium',
        order: 1,
        topics: [
          {
            id: 'tp-3',
            title: 'Eigenvalues & Eigenvectors',
            priority: 'High',
            status: 'Completed',
            completed: true,
            isImportant: true,
            order: 0,
          },
        ],
      },
    ],
  },
  {
    id: 'sub-phys',
    name: 'Physics',
    color: '#059669',
    order: 1,
    chapters: [
      {
        id: 'ch-3',
        title: 'Electromagnetism',
        priority: 'High',
        order: 0,
        topics: [
          {
            id: 'tp-4',
            title: "Gauss's Law",
            priority: 'High',
            status: 'Not Started',
            completed: false,
            isImportant: true,
            order: 0,
          },
        ],
      },
    ],
  },
];

test('computeSubjectProgress and computeOverallProgress calculate exact percentages and remaining counts', () => {
  const mathProg = computeSubjectProgress(sampleSubjects[0]);
  assert.equal(mathProg.totalTopics, 3);
  assert.equal(mathProg.completedTopics, 2);
  assert.equal(mathProg.remainingTopics, 1);
  assert.equal(mathProg.completedChapters, 1); // ch-2 has 1/1 done
  assert.equal(mathProg.remainingChapters, 1);
  assert.equal(mathProg.completedPercent, 67);
  assert.equal(mathProg.remainingPercent, 33);

  const overall = computeOverallProgress(sampleSubjects);
  assert.equal(overall.totalSubjects, 2);
  assert.equal(overall.totalTopics, 4);
  assert.equal(overall.completedTopics, 2);
  assert.equal(overall.remainingTopics, 2);
  assert.equal(overall.completedPercent, 50);
  assert.equal(overall.remainingPercent, 50);

  const emptyOverall = computeOverallProgress([]);
  assert.equal(emptyOverall.completedPercent, 0);
  assert.equal(emptyOverall.remainingPercent, 100);
});

test('computeExamCountdown calculates days, hours, minutes accurately and handles past exams', () => {
  const now = new Date('2026-12-14T09:00:00').getTime();
  const countdown = computeExamCountdown('2026-12-16', '11:30', now);
  assert.equal(countdown.isPast, false);
  assert.equal(countdown.days, 2);
  assert.equal(countdown.hours, 2);
  assert.equal(countdown.minutes, 30);

  const past = computeExamCountdown('2026-12-13', '09:00', now);
  assert.equal(past.isPast, true);
  assert.equal(past.days, 0);
});

test('sortExamsChronologically places nearest future exams first and past exams last', () => {
  const now = new Date('2026-12-14T09:00:00').getTime();
  const exams: ExamEntry[] = [
    {
      id: 'e1',
      subjectName: 'Physics',
      examName: 'Final',
      examDate: '2026-12-25',
      examTime: '09:00',
      syllabusScope: 'All',
    },
    {
      id: 'e2',
      subjectName: 'Chemistry',
      examName: 'Quiz',
      examDate: '2026-12-10',
      examTime: '09:00',
      syllabusScope: 'Ch 1',
    },
    {
      id: 'e3',
      subjectName: 'Math',
      examName: 'Midterm',
      examDate: '2026-12-18',
      examTime: '14:00',
      syllabusScope: 'Ch 1-2',
    },
  ];
  const sorted = sortExamsChronologically(exams, now);
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['e3', 'e1', 'e2']
  );
});

test('reorderByIndex moves item cleanly and normalizes order values', () => {
  const items = [
    { id: 'a', order: 0 },
    { id: 'b', order: 1 },
    { id: 'c', order: 2 },
  ];
  const reordered = reorderByIndex(items, 2, 0);
  assert.deepEqual(
    reordered.map((i) => ({ id: i.id, order: i.order })),
    [
      { id: 'c', order: 0 },
      { id: 'a', order: 1 },
      { id: 'b', order: 2 },
    ]
  );
});

test('filterAndSortTasks filters by priority, level, status, and sorts properly', () => {
  const tasks: StudyTask[] = [
    {
      id: 't1',
      title: 'Quick Flashcards',
      priority: 'Low',
      level: 1,
      completed: false,
      order: 0,
      createdAt: '2026-12-14T00:00:00Z',
    },
    {
      id: 't2',
      title: 'Calculus Problem Set',
      priority: 'High',
      level: 3,
      completed: false,
      order: 1,
      createdAt: '2026-12-14T00:00:00Z',
    },
    {
      id: 't3',
      title: 'Past Paper Review',
      priority: 'High',
      level: 2,
      completed: true,
      order: 2,
      createdAt: '2026-12-14T00:00:00Z',
    },
  ];

  const pendingHigh = filterAndSortTasks(tasks, {
    priority: 'High',
    level: 'All',
    status: 'Pending',
    search: '',
    sortBy: 'custom',
  });
  assert.deepEqual(
    pendingHigh.map((t) => t.id),
    ['t2']
  );

  const sortedByPriority = filterAndSortTasks(tasks, {
    priority: 'All',
    level: 'All',
    status: 'All',
    search: '',
    sortBy: 'priority',
  });
  assert.deepEqual(
    sortedByPriority.map((t) => t.id),
    ['t2', 't3', 't1']
  );
});

test('collectImportantTopics maps every highlighted topic to its exact chapter and subject', () => {
  const allImportant = collectImportantTopics(sampleSubjects);
  assert.equal(allImportant.length, 3);
  assert.equal(allImportant[0].topicTitle, 'Limits & Continuity');
  assert.equal(allImportant[0].chapterTitle, 'Differential Calculus');
  assert.equal(allImportant[0].subjectName, 'Mathematics');

  const physicsImportant = collectImportantTopics(sampleSubjects, 'sub-phys');
  assert.equal(physicsImportant.length, 1);
  assert.equal(physicsImportant[0].chapterTitle, 'Electromagnetism');
});

test('sortSyllabusItems and formatStudySequenceRank behave deterministically', () => {
  const sorted = sortSyllabusItems(sampleSubjects[0].chapters, 'priority-desc');
  assert.equal(sorted[0].title, 'Differential Calculus');
  assert.equal(formatStudySequenceRank(0), '1st Priority Subject');
  assert.equal(formatStudySequenceRank(1), '2nd Priority Subject');
  assert.equal(formatStudySequenceRank(2), '3rd Priority Subject');
  assert.equal(formatStudySequenceRank(3), '4th Priority Subject');
});

test('parseWorkspaceBackup validates and rejects malformed backups', () => {
  assert.equal(parseWorkspaceBackup('not json'), null);
  assert.equal(parseWorkspaceBackup('{"tasks":[]}'), null);

  const valid = parseWorkspaceBackup(
    JSON.stringify({
      version: 1,
      tasks: [{ id: '1', title: 'Test', priority: 'High', level: 3, completed: false, order: 0 }],
      subjects: [],
      exams: [],
      preferences: { theme: 'dark', accent: 'emerald', sidebarCollapsed: false },
      hasSampleData: false,
    })
  );
  assert.ok(valid);
  assert.equal(valid.tasks[0].title, 'Test');
  assert.equal(valid.preferences.theme, 'dark');
  assert.equal(valid.preferences.accent, 'emerald');
});

test('buildCalendarMonthGrid generates 42 cells with accurate current-month boundaries', () => {
  // December 2026 starts on Tuesday (index 2) and has 31 days
  const decGrid = buildCalendarMonthGrid(2026, 11);
  assert.equal(decGrid.length, 42);
  assert.equal(decGrid[0].dateString, '2026-11-29');
  assert.equal(decGrid[0].inCurrentMonth, false);
  assert.equal(decGrid[2].dateString, '2026-12-01');
  assert.equal(decGrid[2].inCurrentMonth, true);
  assert.equal(decGrid[32].dateString, '2026-12-31');
  assert.equal(decGrid[32].inCurrentMonth, true);
  assert.equal(decGrid[33].dateString, '2027-01-01');
  assert.equal(decGrid[33].inCurrentMonth, false);
});

test('resolveExamTypeCategory and matchesExamTypeFilter classify standard and custom exam types', () => {
  assert.equal(resolveExamTypeCategory('Unit Test'), 'Unit Test');
  assert.equal(resolveExamTypeCategory('Mid-Term Assessment'), 'Half-Yearly / Mid-Term Exam');
  assert.equal(resolveExamTypeCategory('Yearly / Annual / Final Exam'), 'Yearly / Annual / Final Exam');
  assert.equal(resolveExamTypeCategory('Scholarship Olympiad'), OTHER_EXAM_TYPE_OPTION);

  assert.equal(matchesExamTypeFilter('Unit Test', 'All'), true);
  assert.equal(matchesExamTypeFilter('Unit Test', 'Unit Test'), true);
  assert.equal(matchesExamTypeFilter('Unit Test', 'Quarterly Exam'), false);
  assert.equal(matchesExamTypeFilter('Scholarship Olympiad', OTHER_EXAM_TYPE_OPTION), true);
});

test('computeExamSyllabusReadiness resolves by subjectId, name fallback, and returns null when unlinked', () => {
  const byId = computeExamSyllabusReadiness(
    { subjectId: 'sub-math', subjectName: 'Anything' },
    sampleSubjects
  );
  assert.ok(byId);
  assert.equal(byId.completedPercent, 67);
  assert.equal(byId.completedTopics, 2);
  assert.equal(byId.totalTopics, 3);

  const byName = computeExamSyllabusReadiness(
    { subjectName: '  physics ' },
    sampleSubjects
  );
  assert.ok(byName);
  assert.equal(byName.completedPercent, 0);

  const unlinked = computeExamSyllabusReadiness(
    { subjectName: 'World History' },
    sampleSubjects
  );
  assert.equal(unlinked, null);
});

test('resolveSubjectDisplayColor adapts violet and legacy hexes and formatOrdinalShort formats cleanly', () => {
  assert.equal(resolveSubjectDisplayColor('#7C5CFC'), 'var(--subj-violet)');
  assert.equal(resolveSubjectDisplayColor('#1E3A5F'), 'var(--subj-violet)');
  assert.equal(resolveSubjectDisplayColor('#4F46E5'), 'var(--subj-indigo)');
  assert.equal(resolveSubjectDisplayColor('#2e8b8b'), 'var(--subj-indigo)');
  assert.equal(resolveSubjectDisplayColor('#DB2777'), 'var(--subj-rose)');
  assert.equal(resolveSubjectDisplayColor('#e07a5f'), 'var(--subj-rose)');
  assert.equal(resolveSubjectDisplayColor('#D97706'), 'var(--subj-amber)');
  assert.equal(resolveSubjectDisplayColor('#d99b26'), 'var(--subj-amber)');
  assert.equal(resolveSubjectDisplayColor('#4E7FA0'), '#4E7FA0');
  assert.equal(formatOrdinalShort(0), '1st');
  assert.equal(formatOrdinalShort(1), '2nd');
  assert.equal(formatOrdinalShort(2), '3rd');
  assert.equal(formatOrdinalShort(10), '11th');
});


