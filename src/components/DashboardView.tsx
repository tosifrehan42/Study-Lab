import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Plus,
} from 'lucide-react';
import type {
  ExamEntry,
  NavSection,
  PlannerTab,
  StudyActivityDay,
  StudyTask,
  Subject,
} from '../types/study';
import { computeStreakStats } from '../utils/marksAndStreakLogic';
import {
  PRIORITY_WEIGHT,
  TASK_LEVEL_SHORT,
  computeExamCountdown,
  computeOverallProgress,
  computeSubjectProgress,
  formatExamDayDate,
  formatOrdinalShort,
  getTodayDateString,
  resolveSubjectDisplayColor,
  sortExamsChronologically,
} from '../utils/studyLogic';
import { ConsistencyCalendarCard } from './ConsistencyCalendarCard';
import { ProgressDonut } from './ProgressDonut';

interface DashboardViewProps {
  tasks: StudyTask[];
  subjects: Subject[];
  exams: ExamEntry[];
  studyLog: Record<string, StudyActivityDay>;
  weeklyStudyGoalDays: number;
  onToggleTask: (taskId: string) => void;
  onToggleManualToday: () => void;
  onChangeWeeklyGoal: (goalDays: number) => void;
  onNavigate: (
    section: NavSection,
    options?: { plannerTab?: PlannerTab; subjectId?: string }
  ) => void;
}

const PRIORITY_BADGE_CLASS = {
  High: 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]',
  Medium:
    'border-[var(--priority-medium-border)] bg-[var(--priority-medium-bg)] text-[var(--priority-medium-text)]',
  Low: 'border-[var(--priority-low-border)] bg-[var(--priority-low-bg)] text-[var(--priority-low-text)]',
} as const;

export function DashboardView({
  tasks,
  subjects,
  exams,
  studyLog,
  weeklyStudyGoalDays,
  onToggleTask,
  onToggleManualToday,
  onChangeWeeklyGoal,
  onNavigate,
}: DashboardViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const todayStr = getTodayDateString(nowMs);
  const overall = computeOverallProgress(subjects);
  const streak = computeStreakStats(studyLog, todayStr);
  const isManualCheckedIn = Boolean(studyLog[todayStr]?.manualCheckIn);

  const orderedSubjects = [...subjects].sort((a, b) => a.order - b.order);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const pendingTasks = tasks
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;
      return a.order - b.order;
    });
  const topTasks = pendingTasks.slice(0, 4);

  const sortedExams = sortExamsChronologically(exams, nowMs);
  const upcomingExams = sortedExams.filter(
    (ex) => !computeExamCountdown(ex.examDate, ex.examTime, nowMs).isPast
  );
  const nextExam = upcomingExams[0] ?? null;
  const upcomingPreview = upcomingExams.slice(0, 4);
  const nextExamCountdown = nextExam
    ? computeExamCountdown(nextExam.examDate, nextExam.examTime, nowMs)
    : null;
  const nextExamDateInfo = nextExam ? formatExamDayDate(nextExam.examDate) : null;

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Row 1: 3-Card KPI Strip */}
      <section
        aria-label="Daily overview summary"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        {/* KPI 1: Syllabus Progress with Donut Chart + Linear Bar */}
        <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Syllabus Progress
            </span>
            <BookOpen
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
          </div>

          <div className="mt-3">
            <div className="flex items-center gap-4">
              <ProgressDonut
                percent={overall.completedPercent}
                size={68}
                strokeWidth={7}
                label="Overall syllabus progress"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text-main)]">
                    {overall.completedPercent}%
                  </span>
                  <span className="text-xs font-semibold text-[var(--primary-text)]">
                    Completed
                  </span>
                </div>
                <p className="font-mono mt-0.5 text-xs text-[var(--text-muted)]">
                  {overall.remainingPercent}% remaining
                </p>

                <div
                  className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--primary-soft)]"
                  role="progressbar"
                  aria-valuenow={overall.completedPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Overall syllabus completion"
                >
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
                    style={{ width: `${overall.completedPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-[var(--text-muted)]">
              {overall.totalTopics === 0 ? (
                'Add subjects and topics to track yearly progress.'
              ) : (
                <>
                  <span className="font-mono font-semibold text-[var(--text-secondary)]">
                    {overall.remainingTopics}
                  </span>{' '}
                  pending {overall.remainingTopics === 1 ? 'topic' : 'topics'} ·{' '}
                  <span className="font-mono font-semibold text-[var(--text-secondary)]">
                    {overall.remainingChapters}
                  </span>{' '}
                  {overall.remainingChapters === 1 ? 'chapter' : 'chapters'} left
                </>
              )}
            </p>
          </div>
        </article>

        {/* KPI 2: Next Exam Countdown */}
        <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Next Exam Countdown
            </span>
            <CalendarClock
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
          </div>

          {nextExam && nextExamCountdown && nextExamDateInfo ? (
            <div className="mt-3">
              <p className="font-mono text-2xl font-bold tracking-tight text-[var(--primary-text)] xl:text-[26px]">
                {nextExamCountdown.days}d :{' '}
                {String(nextExamCountdown.hours).padStart(2, '0')}h :{' '}
                {String(nextExamCountdown.minutes).padStart(2, '0')}m
              </p>
              <p className="mt-2 truncate text-sm font-semibold text-[var(--text-main)]">
                {nextExam.subjectName}
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                {nextExam.examName} · {nextExamDateInfo.dayName.slice(0, 3)},{' '}
                {nextExamDateInfo.formattedDate}
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <p className="font-display text-base font-semibold text-[var(--text-main)]">
                No upcoming exams
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Schedule your datesheet to start a live countdown timer.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('datesheet')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-[var(--primary-text)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Exam</span>
              </button>
            </div>
          )}
        </article>

        {/* KPI 3: Study Streak */}
        <article
          data-testid="dashboard-streak-card"
          className="flex flex-col justify-between rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Study Streak
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Longest: {streak.longestStreak} {streak.longestStreak === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <span className="text-xl leading-none" aria-hidden="true">
                🔥
              </span>
              <span className="font-mono text-3xl font-bold tracking-tight text-[var(--text-main)]">
                {streak.currentStreak}
              </span>
              <span className="text-sm font-semibold text-[var(--text-secondary)]">
                {streak.currentStreak === 1 ? 'Day' : 'Days'}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleManualToday}
                aria-pressed={isManualCheckedIn}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isManualCheckedIn
                    ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)] hover:opacity-90'
                    : 'border-transparent bg-[var(--primary-action)] text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isManualCheckedIn ? 'Checked In Today' : 'Check-In Today'}</span>
              </button>

              {streak.studiedToday && !isManualCheckedIn && (
                <span className="text-[11px] font-medium text-[var(--primary-text)]">
                  Active via today&apos;s work
                </span>
              )}
            </div>
          </div>
        </article>
      </section>

      {/* Row 2: Top Priority Tasks & Subject-Wise Progress */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        {/* Left: Today's Top Priority Tasks */}
        <section
          aria-label="Today's Top Priority Tasks"
          className="flex h-full flex-col rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
                Today&apos;s Top Priority Tasks
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {pendingTasks.length === 0
                  ? 'All study tasks completed'
                  : `${pendingTasks.length} pending · showing top ${topTasks.length}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner', { plannerTab: 'tasks' })}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-[var(--primary-text)] hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {topTasks.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <ClipboardCheck
                className="h-7 w-7 text-[var(--primary)]"
                aria-hidden="true"
              />
              <p className="font-display mt-2 text-sm font-semibold text-[var(--text-main)]">
                {tasks.length === 0 ? 'No study tasks yet' : 'All caught up for today'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                {tasks.length === 0
                  ? 'Create prioritized tasks in Study Planner to organize your daily sessions.'
                  : 'Every task on your list is checked off. Add a new one whenever you are ready.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner', { plannerTab: 'tasks' })}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Task Planner</span>
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-light)]">
              {topTasks.map((task) => {
                const subj = task.subjectId ? subjectById.get(task.subjectId) : undefined;
                return (
                  <li
                    key={task.id}
                    className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Mark "${task.title}" as completed`}
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary-text)]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--text-main)]">
                        {task.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[var(--text-muted)]">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            PRIORITY_BADGE_CLASS[task.priority]
                          }`}
                        >
                          {task.priority}
                        </span>
                        <span className="font-medium text-[var(--text-secondary)]">
                          {TASK_LEVEL_SHORT[task.level]}
                        </span>
                        {subj && <span className="truncate">{subj.name}</span>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Subject-Wise Progress Bars */}
        <section
          aria-label="Subject-Wise Progress"
          className="flex h-full flex-col rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
                Subject-Wise Progress
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Ordered by your custom study sequence
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner', { plannerTab: 'syllabus' })}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-[var(--primary-text)] hover:underline"
            >
              <span>Manage Syllabus</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {orderedSubjects.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <BookOpen className="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="font-display mt-2 text-sm font-semibold text-[var(--text-main)]">
                No subjects added yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                Add your academic subjects to organize chapters, topics, and completion progress.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner', { plannerTab: 'syllabus' })}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Subjects</span>
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-light)]">
              {orderedSubjects.map((subject, idx) => {
                const prog = computeSubjectProgress(subject);
                const barColor = resolveSubjectDisplayColor(subject.color);
                return (
                  <li key={subject.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate('planner', {
                          plannerTab: 'syllabus',
                          subjectId: subject.id,
                        })
                      }
                      aria-label={`Open ${subject.name} syllabus (${prog.completedPercent}% completed)`}
                      className="group -mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono shrink-0 text-[11px] font-semibold text-[var(--text-muted)]">
                            {formatOrdinalShort(idx)}
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: barColor }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-sm font-semibold text-[var(--text-main)] group-hover:text-[var(--primary-text)]">
                            {subject.name}
                          </span>
                        </div>
                        <span className="font-mono shrink-0 text-xs font-semibold text-[var(--text-main)]">
                          {prog.completedPercent}% done
                          <span className="font-normal text-[var(--text-muted)]">
                            {' '}
                            · {prog.remainingPercent}% left
                          </span>
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${prog.completedPercent}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>

                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                        {prog.remainingTopics} pending{' '}
                        {prog.remainingTopics === 1 ? 'topic' : 'topics'} ·{' '}
                        {prog.remainingChapters}{' '}
                        {prog.remainingChapters === 1 ? 'chapter' : 'chapters'} remaining
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Row 3: Monthly Consistency Calendar (+ 7-Day Strip) & Upcoming Exams */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        <ConsistencyCalendarCard
          studyLog={studyLog}
          weeklyStudyGoalDays={weeklyStudyGoalDays}
          onChangeWeeklyGoal={onChangeWeeklyGoal}
        />

        {/* Right: Upcoming Exams (up to 4) */}
        <section
          aria-label="Upcoming Exams"
          className="flex h-full flex-col rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
                Upcoming Exams
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {upcomingExams.length === 0
                  ? 'No scheduled exams ahead'
                  : upcomingExams.length === upcomingPreview.length
                    ? `${upcomingExams.length} scheduled upcoming`
                    : `Next ${upcomingPreview.length} of ${upcomingExams.length} upcoming`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('datesheet')}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-[var(--primary-text)] hover:underline"
            >
              <span>View Datesheet</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {upcomingPreview.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <CalendarClock
                className="h-7 w-7 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <p className="font-display mt-2 text-sm font-semibold text-[var(--text-main)]">
                Your datesheet is clear
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                Add single exams, bulk-fill your timetable, or upload a CSV/Excel datesheet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('datesheet')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Exam Datesheet</span>
              </button>
            </div>
          ) : (
            <ul className="mt-4 flex-1 divide-y divide-[var(--border-light)]">
              {upcomingPreview.map((exam) => {
                const cd = computeExamCountdown(exam.examDate, exam.examTime, nowMs);
                const { dayName, formattedDate } = formatExamDayDate(exam.examDate);
                const isUrgent = cd.days <= 5;
                return (
                  <li
                    key={exam.id}
                    className="flex flex-col gap-2.5 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--text-main)]">
                        {exam.subjectName}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-[var(--text-secondary)]">
                        {exam.examName}
                      </p>
                      <p className="mt-1 truncate text-xs text-[var(--text-muted)]">
                        {dayName}, {formattedDate} · {exam.shiftLabel || exam.examTime}
                      </p>
                    </div>

                    <span
                      className={`font-mono inline-flex w-fit shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                        isUrgent
                          ? 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]'
                          : 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                      }`}
                    >
                      {cd.days}d {String(cd.hours).padStart(2, '0')}h{' '}
                      {String(cd.minutes).padStart(2, '0')}m
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
