import { useEffect, useState } from 'react';
import { Calendar, Clock, Edit3, Plus, ScanLine, Trash2 } from 'lucide-react';
import type { ExamEntry, Subject } from '../types/study';
import {
  OTHER_EXAM_TYPE_OPTION,
  computeExamCountdown,
  computeExamSyllabusReadiness,
  formatExamDayDate,
  matchesExamTypeFilter,
  resolveExamTypeCategory,
  sortExamsChronologically,
} from '../utils/studyLogic';
import { CalendarDatePickerPopover } from './CalendarDatePickerPopover';
import { DatesheetModal, type DatesheetModalTab } from './DatesheetModal';
import type { ScannedImportPayload } from './DatesheetScannerTab';

interface ExamDatesheetViewProps {
  exams: ExamEntry[];
  subjects: Subject[];
  onAddExam: (entry: Omit<ExamEntry, 'id'>) => void;
  onAddExamsBulk: (entries: Array<Omit<ExamEntry, 'id'>>) => void;
  onImportScannedExams: (payload: ScannedImportPayload) => void;
  onUpdateExam: (examId: string, updates: Omit<ExamEntry, 'id'>) => void;
  onRequestDeleteExam: (exam: ExamEntry) => void;
  onOpenSubject?: (subjectId: string) => void;
}

const FILTER_OPTIONS = [
  { label: 'All', value: 'All' },
  { label: 'Unit Test', value: 'Unit Test' },
  { label: 'Periodic Test', value: 'Periodic / Monthly Test' },
  { label: 'Quarterly', value: 'Quarterly Exam' },
  { label: 'Half-Yearly', value: 'Half-Yearly / Mid-Term Exam' },
  { label: 'Pre-Board', value: 'Pre-Board Exam' },
  { label: 'Yearly / Final', value: 'Yearly / Annual / Final Exam' },
  { label: 'Practical', value: 'Practical / Viva' },
  { label: 'Custom', value: OTHER_EXAM_TYPE_OPTION },
] as const;

export function ExamDatesheetView({
  exams,
  subjects,
  onAddExam,
  onAddExamsBulk,
  onImportScannedExams,
  onUpdateExam,
  onRequestDeleteExam,
  onOpenSubject,
}: ExamDatesheetViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [quickDateExam, setQuickDateExam] = useState<ExamEntry | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<DatesheetModalTab>('single');
  const [editingExam, setEditingExam] = useState<ExamEntry | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const sortedExams = sortExamsChronologically(exams, nowMs);
  const filteredExams = sortedExams.filter((exam) =>
    matchesExamTypeFilter(exam.examName, typeFilter)
  );
  const upcomingExams = sortedExams.filter(
    (e) => !computeExamCountdown(e.examDate, e.examTime, nowMs).isPast
  );
  const nextExam = upcomingExams[0] ?? null;
  const nextCd = nextExam
    ? computeExamCountdown(nextExam.examDate, nextExam.examTime, nowMs)
    : null;

  const activeFilterLabel =
    FILTER_OPTIONS.find((opt) => opt.value === typeFilter)?.label ?? typeFilter;

  const openAddModal = (tab: DatesheetModalTab = 'single') => {
    setEditingExam(null);
    setModalInitialTab(tab);
    setModalOpen(true);
  };

  const openEditModal = (exam: ExamEntry) => {
    setEditingExam(exam);
    setModalInitialTab('single');
    setModalOpen(true);
  };

  const handleQuickDateUpdate = (exam: ExamEntry, newDate: string) => {
    onUpdateExam(exam.id, {
      subjectId: exam.subjectId,
      subjectName: exam.subjectName,
      examName: exam.examName,
      examDate: newDate,
      examTime: exam.examTime,
      shiftLabel: exam.shiftLabel,
      syllabusScope: exam.syllabusScope,
      room: exam.room,
    });
    setNowMs(Date.now());
  };

  const getExamTypeBadgeClass = (examName: string) => {
    const category = resolveExamTypeCategory(examName);
    if (category === 'Practical / Viva') {
      return 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-text)]';
    }
    return 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]';
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Top Action & Filter Bar */}
      <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
              Examination Timetable{' '}
              <span className="font-mono text-xs font-medium text-[var(--text-muted)]">
                ({filteredExams.length}
                {typeFilter !== 'All' ? ` of ${sortedExams.length}` : ''})
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {nextExam && nextCd ? (
                <>
                  {upcomingExams.length} upcoming · Next:{' '}
                  <span className="font-medium text-[var(--text-secondary)]">
                    {nextExam.subjectName}
                  </span>{' '}
                  in{' '}
                  <span className="font-mono font-semibold text-[var(--primary-text)]">
                    {nextCd.days}d {String(nextCd.hours).padStart(2, '0')}h{' '}
                    {String(nextCd.minutes).padStart(2, '0')}m
                  </span>
                </>
              ) : (
                'Track exam dates, live countdowns, and subject syllabus readiness in one place.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddModal('scan')}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-text)] transition-colors hover:border-[var(--primary-cool)] hover:bg-[var(--primary-cool-soft)]"
            >
              <ScanLine className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Scan Datesheet</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('single')}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] bg-[var(--primary-action)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-contrast)] transition-colors hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Add / Upload Datesheet</span>
            </button>
          </div>
        </div>

        {/* Concise Exam Type Filter Bar */}
        <div
          className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-light)] pt-4"
          role="group"
          aria-label="Filter datesheet by exam type"
        >
          {FILTER_OPTIONS.map((option) => {
            const isActive = typeFilter === option.value;
            const matchCount =
              option.value === 'All'
                ? sortedExams.length
                : sortedExams.filter((ex) => matchesExamTypeFilter(ex.examName, option.value))
                    .length;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTypeFilter(option.value)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--primary-text)]'
                    : 'border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]'
                }`}
              >
                <span>{option.label}</span>
                <span className="font-mono text-[11px] opacity-75">{matchCount}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Clean Responsive Timetable */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)]">
        {sortedExams.length === 0 ? (
          <div className="p-10 text-center">
            <Clock className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="font-display mt-2 text-base font-semibold text-[var(--text-main)]">
              No exams scheduled yet
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Add a single exam, bulk-fill all subjects, upload CSV/Excel, or scan an image / PDF datesheet.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => openAddModal('scan')}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-4 py-2 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-cool-soft)]"
              >
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                <span>Scan Datesheet</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('single')}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add / Upload Datesheet</span>
              </button>
            </div>
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-base font-semibold text-[var(--text-main)]">
              No exams match &ldquo;{activeFilterLabel}&rdquo;
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Choose another exam type filter or schedule a new exam in this category.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setTypeFilter('All')}
                className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                Show All Exams
              </button>
              <button
                type="button"
                onClick={() => openAddModal('single')}
                className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
              >
                Add Exam
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--border-light)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-muted)]">
                    <th className="px-5 py-3.5">Subject &amp; Type</th>
                    <th className="px-4 py-3.5">Date &amp; Day</th>
                    <th className="px-4 py-3.5">Shift / Time</th>
                    <th className="px-4 py-3.5">Chapters Included</th>
                    <th className="px-4 py-3.5">Syllabus Readiness</th>
                    <th className="px-4 py-3.5 text-right">Countdown</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-light)] text-sm">
                  {filteredExams.map((exam) => {
                    const cd = computeExamCountdown(exam.examDate, exam.examTime, nowMs);
                    const { dayName, formattedDate } = formatExamDayDate(exam.examDate);
                    const readiness = computeExamSyllabusReadiness(exam, subjects);
                    const isUrgent = !cd.isPast && cd.days <= 5;

                    return (
                      <tr
                        key={exam.id}
                        className="transition-colors hover:bg-[var(--bg-row-hover)]"
                      >
                        <td className="px-5 py-4 align-top">
                          <p className="font-semibold text-[var(--text-main)]">
                            {exam.subjectName}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getExamTypeBadgeClass(
                                exam.examName
                              )}`}
                            >
                              {exam.examName}
                            </span>
                            {exam.room && (
                              <span className="text-xs text-[var(--text-muted)]">
                                {exam.room}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-[var(--text-main)]">
                            {formattedDate}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{dayName}</p>
                          <button
                            type="button"
                            onClick={() => setQuickDateExam(exam)}
                            aria-label={`Change date for "${exam.subjectName} ${exam.examName}"`}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                          >
                            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Change Date</span>
                          </button>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <p className="font-mono text-xs font-semibold text-[var(--text-main)]">
                            {exam.examTime}
                          </p>
                          {exam.shiftLabel && (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {exam.shiftLabel}
                            </p>
                          )}
                        </td>

                        <td className="max-w-[230px] px-4 py-4 align-top text-xs leading-relaxed text-[var(--text-secondary)]">
                          {exam.syllabusScope || 'No chapters listed'}
                        </td>

                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          {readiness ? (
                            <button
                              type="button"
                              onClick={() => onOpenSubject?.(readiness.subjectId)}
                              aria-label={`Open ${readiness.subjectName} syllabus (${readiness.completedPercent}% ready)`}
                              className="group w-28 text-left"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-mono font-semibold text-[var(--primary-text)] group-hover:underline">
                                  {readiness.completedPercent}%
                                </span>
                                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                  {readiness.completedTopics}/{readiness.totalTopics}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                                <div
                                  className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
                                  style={{ width: `${readiness.completedPercent}%` }}
                                />
                              </div>
                            </button>
                          ) : (
                            <span
                              className="font-mono text-xs text-[var(--text-muted)]"
                              aria-label="No linked subject"
                            >
                              —
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 text-right align-top whitespace-nowrap">
                          {cd.isPast ? (
                            <span className="inline-flex rounded-full border border-[var(--border-light)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                              Completed
                            </span>
                          ) : (
                            <span
                              className={`font-mono inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                isUrgent
                                  ? 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]'
                                  : 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                              }`}
                            >
                              {cd.days}d {String(cd.hours).padStart(2, '0')}h{' '}
                              {String(cd.minutes).padStart(2, '0')}m
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-right align-top whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(exam)}
                              aria-label={`Edit exam "${exam.subjectName} ${exam.examName}"`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteExam(exam)}
                              aria-label={`Delete exam "${exam.subjectName} ${exam.examName}"`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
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

            {/* Mobile Stacked List (zero horizontal scroll) */}
            <ul className="divide-y divide-[var(--border-light)] md:hidden">
              {filteredExams.map((exam) => {
                const cd = computeExamCountdown(exam.examDate, exam.examTime, nowMs);
                const { dayName, formattedDate } = formatExamDayDate(exam.examDate);
                const readiness = computeExamSyllabusReadiness(exam, subjects);
                const isUrgent = !cd.isPast && cd.days <= 5;

                return (
                  <li key={exam.id} className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-main)]">
                          {exam.subjectName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getExamTypeBadgeClass(
                              exam.examName
                            )}`}
                          >
                            {exam.examName}
                          </span>
                          {exam.room && (
                            <span className="text-xs text-[var(--text-muted)]">{exam.room}</span>
                          )}
                        </div>
                      </div>

                      {cd.isPast ? (
                        <span className="shrink-0 rounded-full border border-[var(--border-light)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                          Completed
                        </span>
                      ) : (
                        <span
                          className={`font-mono shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            isUrgent
                              ? 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]'
                              : 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                          }`}
                        >
                          {cd.days}d {String(cd.hours).padStart(2, '0')}h{' '}
                          {String(cd.minutes).padStart(2, '0')}m
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono font-medium text-[var(--text-main)]">
                        {dayName}, {formattedDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{exam.shiftLabel || exam.examTime}</span>
                    </div>

                    {exam.syllabusScope && (
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {exam.syllabusScope}
                      </p>
                    )}

                    {readiness && (
                      <button
                        type="button"
                        onClick={() => onOpenSubject?.(readiness.subjectId)}
                        className="block w-full text-left"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--text-muted)]">Syllabus Readiness</span>
                          <span className="font-mono font-semibold text-[var(--primary-text)]">
                            {readiness.completedPercent}% ({readiness.completedTopics}/
                            {readiness.totalTopics})
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--primary)]"
                            style={{ width: `${readiness.completedPercent}%` }}
                          />
                        </div>
                      </button>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setQuickDateExam(exam)}
                        aria-label={`Change date for "${exam.subjectName} ${exam.examName}" (mobile)`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-text)] hover:underline"
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Change Date</span>
                      </button>

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(exam)}
                          aria-label={`Edit exam "${exam.subjectName} ${exam.examName}" (mobile)`}
                          className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteExam(exam)}
                          aria-label={`Delete exam "${exam.subjectName} ${exam.examName}" (mobile)`}
                          className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {/* Row Quick Visual Calendar Date Picker Overlay */}
      {quickDateExam && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#13111C]/45 p-4 backdrop-blur-xs">
          <button
            type="button"
            aria-label="Close calendar picker"
            onClick={() => setQuickDateExam(null)}
            className="fixed inset-0 cursor-default"
          />
          <div className="relative z-10">
            <CalendarDatePickerPopover
              value={quickDateExam.examDate}
              heading={`Change Date · ${quickDateExam.subjectName}`}
              onSelectDate={(newDate) => handleQuickDateUpdate(quickDateExam, newDate)}
              onClose={() => setQuickDateExam(null)}
            />
          </div>
        </div>
      )}

      {/* Unified 4-Tab Add / Upload / Scan / Edit Datesheet Modal */}
      {modalOpen && (
        <DatesheetModal
          subjects={subjects}
          exams={exams}
          editingExam={editingExam}
          initialTab={modalInitialTab}
          onClose={() => setModalOpen(false)}
          onSaveSingleExam={(entry, editingId) => {
            if (editingId) onUpdateExam(editingId, entry);
            else onAddExam(entry);
            setNowMs(Date.now());
          }}
          onSaveBulkExams={(entries) => {
            onAddExamsBulk(entries);
            setNowMs(Date.now());
          }}
          onImportScannedExams={(payload) => {
            onImportScannedExams(payload);
            setNowMs(Date.now());
          }}
        />
      )}
    </div>
  );
}
