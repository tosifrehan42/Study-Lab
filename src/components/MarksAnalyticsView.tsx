import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart2,
  BarChart3,
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  ExamEntry,
  ExamScoreEntry,
  ScoreCategory,
  Subject,
} from '../types/study';
import {
  computeMarksSummary,
  computeScorePercentage,
  filterScoresForTable,
  filterScoresForTrendChart,
} from '../utils/marksAndStreakLogic';
import {
  EXAM_TYPE_OPTIONS,
  OTHER_EXAM_TYPE_OPTION,
  formatExamDayDate,
  getTodayDateString,
  resolveExamTypeCategory,
} from '../utils/studyLogic';
import { CalendarDatePickerPopover } from './CalendarDatePickerPopover';
import { ScoreTrendChart } from './ScoreTrendChart';

interface MarksAnalyticsViewProps {
  scores: ExamScoreEntry[];
  subjects: Subject[];
  exams: ExamEntry[];
  onAddScore: (entry: Omit<ExamScoreEntry, 'id' | 'createdAt'>) => void;
  onUpdateScore: (
    scoreId: string,
    updates: Omit<ExamScoreEntry, 'id' | 'createdAt'>
  ) => void;
  onRequestDeleteScore: (score: ExamScoreEntry) => void;
}

const SCORE_EXAM_TYPE_OPTIONS = ['Mock Test', 'Practice Paper', ...EXAM_TYPE_OPTIONS] as const;
const NOTE_CLAMP_THRESHOLD = 90;

export function MarksAnalyticsView({
  scores,
  subjects,
  exams,
  onAddScore,
  onUpdateScore,
  onRequestDeleteScore,
}: MarksAnalyticsViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<ScoreCategory | 'All'>('All');
  const [chartMode, setChartMode] = useState<'line' | 'bar'>('line');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(() => new Set());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingScoreId, setEditingScoreId] = useState<string | null>(null);
  const [category, setCategory] = useState<ScoreCategory>('Mock Test');
  const [linkedExamId, setLinkedExamId] = useState('');
  const [subjectMode, setSubjectMode] = useState<'existing' | 'custom'>('existing');
  const [subjectId, setSubjectId] = useState('');
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [examName, setExamName] = useState('');
  const [selectedExamType, setSelectedExamType] = useState<string>('Mock Test');
  const [customExamType, setCustomExamType] = useState('');
  const [testDate, setTestDate] = useState(() => getTodayDateString());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [marksScoredInput, setMarksScoredInput] = useState('');
  const [maxMarksInput, setMaxMarksInput] = useState('100');
  const [mistakeAnalysis, setMistakeAnalysis] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (calendarOpen) setCalendarOpen(false);
        else setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen, calendarOpen]);

  const orderedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.order - b.order),
    [subjects]
  );

  const subjectColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of orderedSubjects) {
      map.set(s.name, s.color);
    }
    return map;
  }, [orderedSubjects]);

  const filterSubjectNames = useMemo(() => {
    const names = new Set<string>();
    for (const s of orderedSubjects) names.add(s.name);
    for (const sc of scores) names.add(sc.subjectName);
    return Array.from(names);
  }, [orderedSubjects, scores]);

  const summary = useMemo(() => computeMarksSummary(scores), [scores]);

  const trendScores = useMemo(
    () => filterScoresForTrendChart(scores, subjectFilter, categoryFilter),
    [scores, subjectFilter, categoryFilter]
  );

  const tableScores = useMemo(
    () =>
      filterScoresForTable(scores, {
        subjectName: subjectFilter,
        category: categoryFilter,
        search: searchQuery,
      }),
    [scores, subjectFilter, categoryFilter, searchQuery]
  );

  const toggleNoteExpanded = (scoreId: string) => {
    setExpandedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(scoreId)) next.delete(scoreId);
      else next.add(scoreId);
      return next;
    });
  };

  const openCreateModal = () => {
    setEditingScoreId(null);
    setCategory('Mock Test');
    setLinkedExamId('');
    if (orderedSubjects.length > 0) {
      setSubjectMode('existing');
      setSubjectId(orderedSubjects[0].id);
      setCustomSubjectName('');
    } else {
      setSubjectMode('custom');
      setSubjectId('');
      setCustomSubjectName('');
    }
    setExamName('');
    setSelectedExamType('Mock Test');
    setCustomExamType('');
    setTestDate(getTodayDateString());
    setCalendarOpen(false);
    setMarksScoredInput('');
    setMaxMarksInput('100');
    setMistakeAnalysis('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (entry: ExamScoreEntry) => {
    setEditingScoreId(entry.id);
    setCategory(entry.category);
    setLinkedExamId(entry.linkedExamId || '');
    const matchedSubj =
      (entry.subjectId && subjects.find((s) => s.id === entry.subjectId)) ||
      subjects.find(
        (s) => s.name.trim().toLowerCase() === entry.subjectName.trim().toLowerCase()
      );
    if (matchedSubj) {
      setSubjectMode('existing');
      setSubjectId(matchedSubj.id);
      setCustomSubjectName('');
    } else {
      setSubjectMode('custom');
      setSubjectId('');
      setCustomSubjectName(entry.subjectName);
    }

    setExamName(entry.examName);
    const exactType = SCORE_EXAM_TYPE_OPTIONS.find(
      (opt) => opt.toLowerCase() === entry.examType.trim().toLowerCase()
    );
    if (exactType) {
      setSelectedExamType(exactType);
      setCustomExamType('');
    } else {
      setSelectedExamType(OTHER_EXAM_TYPE_OPTION);
      setCustomExamType(entry.examType);
    }

    setTestDate(entry.testDate || getTodayDateString());
    setCalendarOpen(false);
    setMarksScoredInput(String(entry.marksScored));
    setMaxMarksInput(String(entry.maxMarks));
    setMistakeAnalysis(entry.mistakeAnalysis);
    setFormError('');
    setModalOpen(true);
  };

  const handleLinkDatesheetExam = (selectedId: string) => {
    setLinkedExamId(selectedId);
    const matched = exams.find((ex) => ex.id === selectedId);
    if (!matched) return;

    const matchedSubj =
      (matched.subjectId && subjects.find((s) => s.id === matched.subjectId)) ||
      subjects.find(
        (s) => s.name.trim().toLowerCase() === matched.subjectName.trim().toLowerCase()
      );
    if (matchedSubj) {
      setSubjectMode('existing');
      setSubjectId(matchedSubj.id);
      setCustomSubjectName('');
    } else {
      setSubjectMode('custom');
      setSubjectId('');
      setCustomSubjectName(matched.subjectName);
    }

    setExamName(matched.examName);
    const resolvedType = resolveExamTypeCategory(matched.examName);
    if (resolvedType === OTHER_EXAM_TYPE_OPTION) {
      setSelectedExamType(OTHER_EXAM_TYPE_OPTION);
      setCustomExamType(matched.examName);
    } else {
      setSelectedExamType(resolvedType);
      setCustomExamType('');
    }
    if (matched.examDate) {
      setTestDate(matched.examDate);
    }
    if (formError) setFormError('');
  };

  const parsedScored = Number(marksScoredInput);
  const parsedMax = Number(maxMarksInput);
  const hasValidMarksPreview =
    marksScoredInput.trim() !== '' &&
    maxMarksInput.trim() !== '' &&
    Number.isFinite(parsedScored) &&
    Number.isFinite(parsedMax) &&
    parsedMax > 0 &&
    parsedScored >= 0 &&
    parsedScored <= parsedMax;

  const livePercentPreview = hasValidMarksPreview
    ? computeScorePercentage(parsedScored, parsedMax)
    : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const linkedSubject =
      subjectMode === 'existing' ? subjects.find((s) => s.id === subjectId) : undefined;
    const resolvedSubjectName =
      subjectMode === 'existing' ? linkedSubject?.name || '' : customSubjectName.trim();

    const resolvedExamType =
      selectedExamType === OTHER_EXAM_TYPE_OPTION
        ? customExamType.trim()
        : selectedExamType;

    const trimmedExamName = examName.trim() || resolvedExamType;

    if (!resolvedSubjectName) {
      setFormError('Please select or enter a subject name.');
      return;
    }
    if (!resolvedExamType) {
      setFormError('Please enter a custom exam type.');
      return;
    }
    if (!trimmedExamName) {
      setFormError('Please enter a test or exam name.');
      return;
    }
    if (!testDate) {
      setFormError('Please select a test date from the calendar.');
      return;
    }
    if (
      marksScoredInput.trim() === '' ||
      maxMarksInput.trim() === '' ||
      !Number.isFinite(parsedScored) ||
      !Number.isFinite(parsedMax) ||
      parsedMax <= 0
    ) {
      setFormError('Please enter valid numeric Marks Scored and Total Marks (> 0).');
      return;
    }
    if (parsedScored < 0 || parsedScored > parsedMax) {
      setFormError('Marks Scored must be between 0 and Total Marks.');
      return;
    }

    const payload: Omit<ExamScoreEntry, 'id' | 'createdAt'> = {
      category,
      linkedExamId: category === 'Datesheet Exam' && linkedExamId ? linkedExamId : undefined,
      subjectId: linkedSubject?.id,
      subjectName: resolvedSubjectName,
      examName: trimmedExamName,
      examType: resolvedExamType,
      testDate,
      marksScored: parsedScored,
      maxMarks: parsedMax,
      mistakeAnalysis: mistakeAnalysis.trim(),
    };

    if (editingScoreId) {
      onUpdateScore(editingScoreId, payload);
    } else {
      onAddScore(payload);
    }
    setModalOpen(false);
  };

  const getPercentBadgeClass = (pct: number) => {
    if (pct >= 80) {
      return 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]';
    }
    if (pct >= 60) {
      return 'border-[var(--priority-medium-border)] bg-[var(--priority-medium-bg)] text-[var(--priority-medium-text)]';
    }
    return 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]';
  };

  const renderMistakeNote = (entry: ExamScoreEntry) => {
    if (!entry.mistakeAnalysis) {
      return <span className="text-[var(--text-muted)]">No mistake notes recorded</span>;
    }
    const isLong = entry.mistakeAnalysis.length > NOTE_CLAMP_THRESHOLD;
    const isExpanded = expandedNoteIds.has(entry.id);
    if (!isLong) {
      return <span>{entry.mistakeAnalysis}</span>;
    }
    return (
      <div>
        <p className={isExpanded ? '' : 'line-clamp-2'}>{entry.mistakeAnalysis}</p>
        <button
          type="button"
          onClick={() => toggleNoteExpanded(entry.id)}
          aria-expanded={isExpanded}
          className="mt-1 text-[11px] font-semibold text-[var(--primary-text)] hover:underline"
        >
          {isExpanded ? 'Show less' : 'Read more'}
        </button>
      </div>
    );
  };

  const modalDateInfo = formatExamDayDate(testDate);

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Header & Single Primary CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
            Mock Test &amp; Exam Performance
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Log scores, track percentage trends, and reflect on weak topics after every test.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] bg-[var(--primary-action)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-contrast)] transition-colors hover:bg-[var(--primary-hover)]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Log Test Score</span>
        </button>
      </div>

      {/* 3 Summary Metric Cards */}
      <section
        aria-label="Marks performance summary"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        <article className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Overall Average (%)
            </span>
            <BarChart3
              className="h-4 w-4 shrink-0 text-[var(--secondary-cool)]"
              aria-hidden="true"
            />
          </div>
          {summary.overallAveragePercent !== null ? (
            <>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tracking-tight text-[var(--text-main)]">
                  {summary.overallAveragePercent}%
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  across {summary.totalTests} {summary.totalTests === 1 ? 'test' : 'tests'}
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--secondary-cool)] transition-[width] duration-300"
                  style={{ width: `${summary.overallAveragePercent}%` }}
                />
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Log your first test score to calculate your overall average.
            </p>
          )}
        </article>

        <article className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Highest Scoring Subject
            </span>
            <Award
              className="h-4 w-4 shrink-0 text-[var(--secondary-cool)]"
              aria-hidden="true"
            />
          </div>
          {summary.bestSubject ? (
            <>
              <p className="font-display mt-3 truncate text-lg font-bold text-[var(--text-main)]">
                {summary.bestSubject.subjectName}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                <span className="font-mono font-semibold text-[var(--secondary-cool-text)]">
                  {summary.bestSubject.averagePercent}% average
                </span>{' '}
                <span aria-hidden="true">·</span> {summary.bestSubject.testCount}{' '}
                {summary.bestSubject.testCount === 1 ? 'entry' : 'entries'}
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              No subject scores recorded yet.
            </p>
          )}
        </article>

        <article className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Focus Area Subject
            </span>
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-[var(--accent-warm)]"
              aria-hidden="true"
            />
          </div>
          {summary.needsImprovementSubject ? (
            <>
              <p className="font-display mt-3 truncate text-lg font-bold text-[var(--text-main)]">
                {summary.needsImprovementSubject.subjectName}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                <span className="font-mono font-semibold text-[var(--accent-warm-text)]">
                  {summary.needsImprovementSubject.averagePercent}% average
                </span>{' '}
                <span aria-hidden="true">·</span> {summary.needsImprovementSubject.testCount}{' '}
                {summary.needsImprovementSubject.testCount === 1 ? 'entry' : 'entries'}
              </p>
            </>
          ) : summary.bestSubject ? (
            <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              Log scores in at least two subjects to compare and spotlight your focus area.
            </p>
          ) : (
            <p className="mt-3 text-sm text-[var(--text-muted)]">Waiting for test history.</p>
          )}
        </article>
      </section>

      {/* Score Trend Chart Card */}
      <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">
              Score Trend Over Time
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Hover or select any point to inspect marks and date
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="trend-subject-filter" className="sr-only">
              Filter chart and table by subject
            </label>
            <select
              id="trend-subject-filter"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-main)]"
            >
              <option value="All">All Subjects</option>
              {filterSubjectNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <div
              className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5"
              role="group"
              aria-label="Filter scores by category"
            >
              {(['All', 'Mock Test', 'Datesheet Exam'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={categoryFilter === cat}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div
              className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5"
              role="group"
              aria-label="Chart display mode"
            >
              <button
                type="button"
                onClick={() => setChartMode('line')}
                aria-pressed={chartMode === 'line'}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  chartMode === 'line'
                    ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Line</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                aria-pressed={chartMode === 'bar'}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  chartMode === 'bar'
                    ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`}
              >
                <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bar</span>
              </button>
            </div>
          </div>
        </div>

        <ScoreTrendChart
          scores={trendScores}
          subjectColorMap={subjectColorMap}
          selectedSubject={subjectFilter}
          mode={chartMode}
        />
      </section>

      {/* Score & Mistake Analysis History */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-light)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">
            Score &amp; Mistake Analysis{' '}
            <span className="font-mono text-xs font-medium text-[var(--text-muted)]">
              ({tableScores.length}
              {tableScores.length !== scores.length ? ` of ${scores.length}` : ''})
            </span>
          </h3>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search score history"
              placeholder="Search test, subject, or mistakes..."
              className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        {scores.length === 0 ? (
          <div className="p-10 text-center">
            <BarChart3 className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="font-display mt-2 text-base font-semibold text-[var(--text-main)]">
              No scores logged yet
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Record your mock tests and exam marks to analyze averages and spot weak topics.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Log Test Score</span>
            </button>
          </div>
        ) : tableScores.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-base font-semibold text-[var(--text-main)]">
              No scores match your current filters
            </p>
            <button
              type="button"
              onClick={() => {
                setSubjectFilter('All');
                setCategoryFilter('All');
                setSearchQuery('');
              }}
              className="mt-3 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--border-light)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-muted)]">
                    <th className="px-5 py-3">Exam / Test Name</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Marks</th>
                    <th className="px-4 py-3 text-right">Percentage</th>
                    <th className="px-4 py-3">Mistake Analysis / Weak Topics</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-light)] text-sm">
                  {tableScores.map((entry) => {
                    const pct = computeScorePercentage(entry.marksScored, entry.maxMarks);
                    const { dayName, formattedDate } = formatExamDayDate(entry.testDate);
                    return (
                      <tr
                        key={entry.id}
                        className="transition-colors hover:bg-[var(--bg-row-hover)]"
                      >
                        <td className="px-5 py-4 align-top">
                          <p className="font-semibold text-[var(--text-main)]">
                            {entry.examName}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {entry.subjectName} <span aria-hidden="true">·</span> {entry.category}
                            {entry.examType.trim().toLowerCase() !==
                              entry.examName.trim().toLowerCase() &&
                            entry.examType.trim().toLowerCase() !==
                              entry.category.trim().toLowerCase()
                              ? ` · ${entry.examType}`
                              : ''}
                          </p>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-[var(--text-main)]">
                            {formattedDate}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{dayName}</p>
                        </td>

                        <td className="font-mono px-4 py-4 text-right align-top text-xs font-semibold whitespace-nowrap text-[var(--text-main)]">
                          {entry.marksScored} / {entry.maxMarks}
                        </td>

                        <td className="px-4 py-4 text-right align-top whitespace-nowrap">
                          <span
                            className={`font-mono inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${getPercentBadgeClass(
                              pct
                            )}`}
                          >
                            {pct}%
                          </span>
                        </td>

                        <td className="max-w-sm px-4 py-4 align-top text-xs leading-relaxed text-[var(--text-secondary)]">
                          {renderMistakeNote(entry)}
                        </td>

                        <td className="px-5 py-4 text-right align-top whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              aria-label={`Edit score "${entry.examName}"`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteScore(entry)}
                              aria-label={`Delete score "${entry.examName}"`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--accent-warm-soft)] hover:text-[var(--accent-warm-text)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <ul className="divide-y divide-[var(--border-light)] md:hidden">
              {tableScores.map((entry) => {
                const pct = computeScorePercentage(entry.marksScored, entry.maxMarks);
                const { dayName, formattedDate } = formatExamDayDate(entry.testDate);
                return (
                  <li key={entry.id} className="space-y-2.5 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-main)]">
                          {entry.examName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {entry.subjectName} · {entry.category}
                        </p>
                      </div>
                      <span
                        className={`font-mono shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${getPercentBadgeClass(
                          pct
                        )}`}
                      >
                        {pct}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                      <span>
                        {dayName}, {formattedDate}
                      </span>
                      <span className="font-mono font-semibold text-[var(--text-main)]">
                        {entry.marksScored} / {entry.maxMarks}
                      </span>
                    </div>

                    <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {renderMistakeNote(entry)}
                    </div>

                    <div className="flex justify-end gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        aria-label={`Edit score "${entry.examName}" (mobile)`}
                        className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteScore(entry)}
                        aria-label={`Delete score "${entry.examName}" (mobile)`}
                        className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--accent-warm-soft)] hover:text-[var(--accent-warm-text)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {/* Log / Edit Score Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="score-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="score-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {editingScoreId ? 'Edit Test Score' : 'Log Mock Test / Exam Score'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close score dialog"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Assessment Category
                </span>
                <div className="mt-1.5 inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-1">
                  {(['Mock Test', 'Datesheet Exam'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        if (
                          cat === 'Mock Test' &&
                          selectedExamType !== 'Mock Test' &&
                          selectedExamType !== 'Practice Paper'
                        ) {
                          setSelectedExamType('Mock Test');
                        }
                      }}
                      className={`whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                        category === cat
                          ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {category === 'Datesheet Exam' && exams.length > 0 && (
                <div>
                  <label
                    htmlFor="score-datesheet-link"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Pre-fill from Datesheet Exam (Optional)
                  </label>
                  <select
                    id="score-datesheet-link"
                    value={linkedExamId}
                    onChange={(e) => handleLinkDatesheetExam(e.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value="">Choose a scheduled exam...</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.subjectName} — {ex.examName} ({ex.examDate})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {orderedSubjects.length > 0 && (
                <div className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => setSubjectMode('existing')}
                    className={`whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      subjectMode === 'existing'
                        ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Link Existing Subject
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubjectMode('custom')}
                    className={`whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      subjectMode === 'custom'
                        ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Custom Subject Name
                  </button>
                </div>
              )}

              {subjectMode === 'existing' && orderedSubjects.length > 0 ? (
                <div>
                  <label
                    htmlFor="score-subject-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Subject *
                  </label>
                  <select
                    id="score-subject-select"
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    {orderedSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="score-custom-subject"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Subject Name *
                  </label>
                  <input
                    id="score-custom-subject"
                    type="text"
                    value={customSubjectName}
                    onChange={(e) => {
                      setCustomSubjectName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g., Applied Mathematics"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="score-exam-name"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Test / Exam Name *
                  </label>
                  <input
                    id="score-exam-name"
                    type="text"
                    value={examName}
                    onChange={(e) => {
                      setExamName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g., Full Syllabus Mock #3"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="score-exam-type"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Exam Type *
                  </label>
                  <select
                    id="score-exam-type"
                    value={selectedExamType}
                    onChange={(e) => {
                      setSelectedExamType(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    {SCORE_EXAM_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value={OTHER_EXAM_TYPE_OPTION}>{OTHER_EXAM_TYPE_OPTION}</option>
                  </select>
                </div>
              </div>

              {selectedExamType === OTHER_EXAM_TYPE_OPTION && (
                <div>
                  <label
                    htmlFor="score-custom-exam-type"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Custom Exam Type *
                  </label>
                  <input
                    id="score-custom-exam-type"
                    type="text"
                    value={customExamType}
                    onChange={(e) => {
                      setCustomExamType(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g., Chapter Evaluation"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <span
                    id="score-date-label"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Test Date *
                  </span>
                  <button
                    type="button"
                    aria-labelledby="score-date-label"
                    aria-expanded={calendarOpen}
                    onClick={() => setCalendarOpen(true)}
                    className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs font-medium text-[var(--text-main)] transition-colors hover:border-[var(--primary-cool)]"
                  >
                    <span className="truncate font-mono">
                      {testDate ? modalDateInfo.formattedDate : 'Select Date'}
                    </span>
                    <Calendar
                      className="h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]"
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="score-marks-scored"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Marks Scored *
                  </label>
                  <input
                    id="score-marks-scored"
                    type="number"
                    step="0.5"
                    min="0"
                    value={marksScoredInput}
                    onChange={(e) => {
                      setMarksScoredInput(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g., 88"
                    className="font-mono mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="score-max-marks"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Total Marks *
                  </label>
                  <input
                    id="score-max-marks"
                    type="number"
                    step="1"
                    min="1"
                    value={maxMarksInput}
                    onChange={(e) => {
                      setMaxMarksInput(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="100"
                    className="font-mono mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text-secondary)]">
                  Calculated Percentage ({modalDateInfo.dayName})
                </span>
                <span className="font-mono text-sm font-bold text-[var(--primary-text)]">
                  {livePercentPreview !== null ? `${livePercentPreview}%` : '—'}
                </span>
              </div>

              <div>
                <label
                  htmlFor="score-mistake-notes"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Mistake Analysis / Weak Topics
                </label>
                <textarea
                  id="score-mistake-notes"
                  rows={3}
                  value={mistakeAnalysis}
                  onChange={(e) => setMistakeAnalysis(e.target.value)}
                  placeholder="Note concepts missed, time management gaps, or topics to revise..."
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
              </div>

              {formError && (
                <p className="rounded-[10px] border border-[var(--accent-warm-border)] bg-[var(--accent-warm-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-warm-text)]">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[10px] border border-[var(--border-light)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  {editingScoreId ? 'Update Score' : 'Save Score'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Top-Layer Calendar Popover for Test Date */}
      {modalOpen && calendarOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#13111C]/45 p-4">
          <button
            type="button"
            aria-label="Close calendar popover"
            onClick={() => setCalendarOpen(false)}
            className="fixed inset-0 cursor-default"
          />
          <div className="relative z-10">
            <CalendarDatePickerPopover
              value={testDate}
              heading="Select Test Date"
              onSelectDate={(dateStr) => {
                setTestDate(dateStr);
                if (formError) setFormError('');
              }}
              onClose={() => setCalendarOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
