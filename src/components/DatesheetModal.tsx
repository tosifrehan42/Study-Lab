import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  CalendarPlus,
  Download,
  FileSpreadsheet,
  Plus,
  ScanLine,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ExamEntry, Subject } from '../types/study';
import {
  generateSampleDatesheetCsv,
  mapSheetRowsToDrafts,
  nextDraftRowId,
  parseDelimitedScheduleText,
  type BulkExamDraftRow,
} from '../utils/datesheetImport';
import {
  EXAM_TYPE_OPTIONS,
  OTHER_EXAM_TYPE_OPTION,
  computeExamCountdown,
  formatExamDayDate,
  getTodayDateString,
} from '../utils/studyLogic';
import { CalendarDatePickerPopover } from './CalendarDatePickerPopover';
import { DatesheetScannerTab, type ScannedImportPayload } from './DatesheetScannerTab';

export type DatesheetModalTab = 'single' | 'bulk' | 'upload' | 'scan';

interface DatesheetModalProps {
  subjects: Subject[];
  exams: ExamEntry[];
  editingExam: ExamEntry | null;
  initialTab?: DatesheetModalTab;
  onClose: () => void;
  onSaveSingleExam: (entry: Omit<ExamEntry, 'id'>, editingId: string | null) => void;
  onSaveBulkExams: (entries: Array<Omit<ExamEntry, 'id'>>) => void;
  onImportScannedExams: (payload: ScannedImportPayload) => void;
}

function getDefaultUpcomingDate(): string {
  const defaultDate = new Date(Date.now() + 7 * 86400000);
  const yyyy = defaultDate.getFullYear();
  const mm = String(defaultDate.getMonth() + 1).padStart(2, '0');
  const dd = String(defaultDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildInitialSubjectRows(subjects: Subject[]): BulkExamDraftRow[] {
  const ordered = [...subjects].sort((a, b) => a.order - b.order);
  if (ordered.length === 0) {
    return [
      {
        rowId: nextDraftRowId(),
        subjectName: '',
        examDate: '',
        examTime: '09:30',
        shiftLabel: 'Morning Shift',
        syllabusScope: '',
      },
    ];
  }
  return ordered.map((subj) => ({
    rowId: nextDraftRowId(),
    subjectId: subj.id,
    subjectName: subj.name,
    examDate: '',
    examTime: '09:30',
    shiftLabel: 'Morning Shift',
    syllabusScope: '',
  }));
}

export function DatesheetModal({
  subjects,
  exams,
  editingExam,
  initialTab = 'single',
  onClose,
  onSaveSingleExam,
  onSaveBulkExams,
  onImportScannedExams,
}: DatesheetModalProps) {
  const isEditing = Boolean(editingExam);
  const orderedSubjects = [...subjects].sort((a, b) => a.order - b.order);

  const [activeTab, setActiveTab] = useState<DatesheetModalTab>(
    isEditing ? 'single' : initialTab
  );

  // Single Entry state
  const [subjectMode, setSubjectMode] = useState<'existing' | 'custom'>(() => {
    if (editingExam) {
      return editingExam.subjectId && subjects.some((s) => s.id === editingExam.subjectId)
        ? 'existing'
        : 'custom';
    }
    return orderedSubjects.length > 0 ? 'existing' : 'custom';
  });
  const [subjectId, setSubjectId] = useState<string>(() => {
    if (editingExam?.subjectId && subjects.some((s) => s.id === editingExam.subjectId)) {
      return editingExam.subjectId;
    }
    return orderedSubjects[0]?.id ?? '';
  });
  const [customSubjectName, setCustomSubjectName] = useState<string>(() =>
    editingExam && !(editingExam.subjectId && subjects.some((s) => s.id === editingExam.subjectId))
      ? editingExam.subjectName
      : ''
  );

  const initialExactType = editingExam
    ? EXAM_TYPE_OPTIONS.find(
        (opt) => opt.toLowerCase() === editingExam.examName.trim().toLowerCase()
      )
    : undefined;

  const [singleExamType, setSingleExamType] = useState<string>(() => {
    if (!editingExam) return EXAM_TYPE_OPTIONS[0];
    return initialExactType ?? OTHER_EXAM_TYPE_OPTION;
  });
  const [singleCustomExamName, setSingleCustomExamName] = useState<string>(() =>
    editingExam && !initialExactType ? editingExam.examName : ''
  );
  const [examDate, setExamDate] = useState<string>(() =>
    editingExam?.examDate || (editingExam ? getTodayDateString() : getDefaultUpcomingDate())
  );
  const [examTime, setExamTime] = useState<string>(() => editingExam?.examTime || '09:30');
  const [shiftLabel, setShiftLabel] = useState<string>(() =>
    editingExam ? editingExam.shiftLabel || '' : 'Morning Shift'
  );
  const [room, setRoom] = useState<string>(() => editingExam?.room || '');
  const [syllabusScope, setSyllabusScope] = useState<string>(
    () => editingExam?.syllabusScope || ''
  );

  // Shared Exam Type for Bulk & Upload tabs
  const [bulkExamType, setBulkExamType] = useState<string>(EXAM_TYPE_OPTIONS[0]);
  const [bulkCustomExamName, setBulkCustomExamName] = useState('');

  // Bulk Multi-Subject rows
  const [bulkRows, setBulkRows] = useState<BulkExamDraftRow[]>(() =>
    buildInitialSubjectRows(subjects)
  );

  // Upload / Paste preview rows
  const [uploadRows, setUploadRows] = useState<BulkExamDraftRow[]>([]);
  const [pastedSchedule, setPastedSchedule] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parseMessage, setParseMessage] = useState('');

  // Top-layer calendar popover target
  const [calendarTarget, setCalendarTarget] = useState<
    | { kind: 'single' }
    | { kind: 'row'; tab: 'bulk' | 'upload'; rowId: string; currentDate: string; label: string }
    | { kind: 'scan'; rowId: string; currentDate: string; label: string }
    | null
  >(null);
  const [scanCalendarUpdate, setScanCalendarUpdate] = useState<{
    rowId: string;
    date: string;
    seq: number;
  } | null>(null);

  const [formError, setFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (calendarTarget) setCalendarTarget(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [calendarTarget, onClose]);

  const updateRow = (
    tab: 'bulk' | 'upload',
    rowId: string,
    updates: Partial<BulkExamDraftRow>
  ) => {
    const setter = tab === 'bulk' ? setBulkRows : setUploadRows;
    setter((prev) => prev.map((row) => (row.rowId === rowId ? { ...row, ...updates } : row)));
    if (formError) setFormError('');
  };

  const removeRow = (tab: 'bulk' | 'upload', rowId: string) => {
    const setter = tab === 'bulk' ? setBulkRows : setUploadRows;
    setter((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const addEmptyRow = (tab: 'bulk' | 'upload') => {
    const setter = tab === 'bulk' ? setBulkRows : setUploadRows;
    setter((prev) => [
      ...prev,
      {
        rowId: nextDraftRowId(),
        subjectName: '',
        examDate: '',
        examTime: '09:30',
        shiftLabel: 'Morning Shift',
        syllabusScope: '',
      },
    ]);
  };

  const handleDownloadSampleTemplate = () => {
    const csv = generateSampleDatesheetCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'study-labs-datesheet-template.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError('');
    setParseMessage('');

    try {
      const lowerName = file.name.toLowerCase();
      let parsed: BulkExamDraftRow[] = [];

      if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
        const text = await file.text();
        parsed = parseDelimitedScheduleText(text, subjects);
      } else {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          setFormError('The uploaded workbook does not contain any sheets.');
          return;
        }
        const sheet = workbook.Sheets[firstSheetName];
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          raw: true,
          defval: '',
        });
        parsed = mapSheetRowsToDrafts(rawRows, subjects);
      }

      if (parsed.length === 0) {
        setFormError(
          'No exam rows were detected in that file. Check the column format using the sample template.'
        );
        return;
      }

      setUploadedFileName(file.name);
      setUploadRows(parsed);
      setParseMessage(
        `Parsed ${parsed.length} exam ${parsed.length === 1 ? 'row' : 'rows'} from ${file.name}. Review below and save.`
      );
    } catch {
      setFormError('Could not parse the selected file. Please try CSV or standard XLSX format.');
    }
  };

  const handleParsePasted = () => {
    setFormError('');
    setParseMessage('');
    const parsed = parseDelimitedScheduleText(pastedSchedule, subjects);
    if (parsed.length === 0) {
      setFormError(
        'Could not find any rows in the pasted text. Format each line as: Subject, YYYY-MM-DD, Time, Chapters'
      );
      return;
    }
    setUploadedFileName('');
    setUploadRows(parsed);
    setParseMessage(
      `Parsed ${parsed.length} exam ${parsed.length === 1 ? 'row' : 'rows'} from pasted schedule.`
    );
  };

  const handleSingleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const linkedSubject =
      subjectMode === 'existing' ? subjects.find((s) => s.id === subjectId) : undefined;
    const resolvedSubjectName =
      subjectMode === 'existing' ? linkedSubject?.name || '' : customSubjectName.trim();
    const resolvedExamName =
      singleExamType === OTHER_EXAM_TYPE_OPTION
        ? singleCustomExamName.trim()
        : singleExamType;

    if (!resolvedSubjectName) {
      setFormError('Please select or enter a subject name.');
      return;
    }
    if (!resolvedExamName) {
      setFormError('Please enter a custom exam name.');
      return;
    }
    if (!examDate) {
      setFormError('Please select an exam date from the calendar.');
      return;
    }

    onSaveSingleExam(
      {
        subjectId: linkedSubject?.id,
        subjectName: resolvedSubjectName,
        examName: resolvedExamName,
        examDate,
        examTime: examTime || '09:30',
        shiftLabel: shiftLabel.trim() || undefined,
        syllabusScope: syllabusScope.trim(),
        room: room.trim() || undefined,
      },
      editingExam?.id ?? null
    );
    onClose();
  };

  const activeRows = activeTab === 'bulk' ? bulkRows : uploadRows;
  const readyRows = activeRows.filter(
    (row) => row.subjectName.trim().length > 0 && row.examDate.trim().length > 0
  );

  const handleBulkSave = () => {
    const resolvedExamName =
      bulkExamType === OTHER_EXAM_TYPE_OPTION ? bulkCustomExamName.trim() : bulkExamType;

    if (!resolvedExamName) {
      setFormError('Please enter a custom exam name at the top.');
      return;
    }
    if (readyRows.length === 0) {
      setFormError(
        'Please ensure at least one row has both a Subject Name and an Exam Date selected.'
      );
      return;
    }

    const entries: Array<Omit<ExamEntry, 'id'>> = readyRows.map((row) => ({
      subjectId:
        row.subjectId ??
        subjects.find(
          (s) => s.name.trim().toLowerCase() === row.subjectName.trim().toLowerCase()
        )?.id,
      subjectName: row.subjectName.trim(),
      examName: resolvedExamName,
      examDate: row.examDate,
      examTime: row.examTime || '09:30',
      shiftLabel: row.shiftLabel.trim() || undefined,
      syllabusScope: row.syllabusScope.trim(),
    }));

    onSaveBulkExams(entries);
    onClose();
  };

  const singleDateInfo = formatExamDayDate(examDate);
  const singleCountdownPreview = computeExamCountdown(examDate, examTime);

  const renderEditableGrid = (rows: BulkExamDraftRow[], tab: 'bulk' | 'upload') => (
    <div className="overflow-x-auto rounded-[10px] border border-[var(--border-light)]">
      <table className="w-full min-w-[780px] border-collapse text-left">
        <thead>
          <tr className="border-b border-[var(--border-light)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-muted)]">
            <th className="px-3.5 py-2.5">Subject Name *</th>
            <th className="px-3.5 py-2.5">Exam Date &amp; Day *</th>
            <th className="px-3.5 py-2.5">Time &amp; Shift</th>
            <th className="px-3.5 py-2.5">Chapters Included</th>
            <th className="px-3.5 py-2.5 text-right">Remove</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-light)] bg-[var(--bg-surface)] text-sm">
          {rows.map((row, idx) => {
            const dateInfo = row.examDate ? formatExamDayDate(row.examDate) : null;
            return (
              <tr key={row.rowId} className="align-top">
                <td className="px-3.5 py-3">
                  <input
                    type="text"
                    value={row.subjectName}
                    onChange={(e) =>
                      updateRow(tab, row.rowId, {
                        subjectName: e.target.value,
                        subjectId: undefined,
                      })
                    }
                    aria-label={`Subject name for row ${idx + 1}`}
                    placeholder="Subject name..."
                    className="w-full min-w-[160px] rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-main)]"
                  />
                </td>

                <td className="px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarTarget({
                        kind: 'row',
                        tab,
                        rowId: row.rowId,
                        currentDate: row.examDate,
                        label: row.subjectName || `Row ${idx + 1}`,
                      })
                    }
                    aria-label={`Select exam date for ${row.subjectName || `row ${idx + 1}`}`}
                    className="flex w-full min-w-[175px] items-center justify-between gap-2 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--primary-cool)]"
                  >
                    {dateInfo ? (
                      <span className="truncate">
                        <span className="font-mono font-semibold text-[var(--text-main)]">
                          {dateInfo.formattedDate}
                        </span>{' '}
                        <span className="text-[var(--text-muted)]">· {dateInfo.dayName}</span>
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">Pick Date</span>
                    )}
                    <Calendar
                      className="h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]"
                      aria-hidden="true"
                    />
                  </button>
                </td>

                <td className="px-3.5 py-3">
                  <div className="flex min-w-[210px] items-center gap-1.5">
                    <input
                      type="time"
                      value={row.examTime}
                      onChange={(e) =>
                        updateRow(tab, row.rowId, { examTime: e.target.value })
                      }
                      aria-label={`Exam time for ${row.subjectName || `row ${idx + 1}`}`}
                      className="font-mono w-[118px] shrink-0 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs text-[var(--text-main)]"
                    />
                    <input
                      type="text"
                      value={row.shiftLabel}
                      onChange={(e) =>
                        updateRow(tab, row.rowId, { shiftLabel: e.target.value })
                      }
                      aria-label={`Shift label for ${row.subjectName || `row ${idx + 1}`}`}
                      placeholder="Shift"
                      className="w-full min-w-[85px] rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs text-[var(--text-main)]"
                    />
                  </div>
                </td>

                <td className="px-3.5 py-3">
                  <input
                    type="text"
                    value={row.syllabusScope}
                    onChange={(e) =>
                      updateRow(tab, row.rowId, { syllabusScope: e.target.value })
                    }
                    aria-label={`Chapters included for ${row.subjectName || `row ${idx + 1}`}`}
                    placeholder="e.g., Chapters 1–4"
                    className="w-full min-w-[180px] rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-main)]"
                  />
                </td>

                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => removeRow(tab, row.rowId)}
                    aria-label={`Remove row ${row.subjectName || idx + 1}`}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--accent-warm-soft)] hover:text-[var(--accent-warm-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const renderSharedExamTypeBar = () => (
    <div className="border-b border-[var(--border-light)] pb-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
      <div>
        <label
          htmlFor="bulk-exam-type-select"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          Exam Name / Type (Applied to All Rows) *
        </label>
        <select
          id="bulk-exam-type-select"
          value={bulkExamType}
          onChange={(e) => {
            setBulkExamType(e.target.value);
            if (formError) setFormError('');
          }}
          className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
        >
          {EXAM_TYPE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          <option value={OTHER_EXAM_TYPE_OPTION}>{OTHER_EXAM_TYPE_OPTION}</option>
        </select>
      </div>

      {bulkExamType === OTHER_EXAM_TYPE_OPTION && (
        <div>
          <label
            htmlFor="bulk-custom-exam-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Custom Exam Name *
          </label>
          <input
            id="bulk-custom-exam-input"
            type="text"
            value={bulkCustomExamName}
            onChange={(e) => {
              setBulkCustomExamName(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="e.g., Term 2 Evaluation"
            className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
          />
        </div>
      )}
      </div>
    </div>
  );

  const modalWidthClass = isEditing || activeTab === 'single'
    ? 'max-w-2xl'
    : activeTab === 'scan'
      ? 'max-w-[1360px]'
      : 'max-w-5xl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="datesheet-modal-title"
    >
      <div
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] shadow-2xl transition-[max-width] duration-200 ${modalWidthClass}`}
      >
        {/* Header */}
        <div className="border-b border-[var(--border-light)] px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="datesheet-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {isEditing ? 'Edit Exam Entry' : 'Add or Upload Datesheet'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEditing
                  ? 'Update the exam details, date, time, or syllabus scope.'
                  : 'Add one exam, fill multiple subjects at once, import CSV/Excel, or scan an image / PDF datesheet.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close datesheet modal"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 4-Tab Switch (Add mode only) */}
          {!isEditing && (
            <div className="mt-4 overflow-x-auto">
              <div
                className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-1"
                role="tablist"
                aria-label="Datesheet entry mode"
              >
                {(
                  [
                    { id: 'single', label: 'Single Entry', icon: CalendarPlus },
                    { id: 'bulk', label: 'Bulk Add Datesheet', icon: Table2 },
                    { id: 'upload', label: 'CSV / Excel', icon: FileSpreadsheet },
                    { id: 'scan', label: 'Scan / Upload', icon: ScanLine },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setFormError('');
                      }}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Tab 1: Single Entry / Edit Form */}
        {activeTab === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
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
                    htmlFor="exam-subject-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Subject *
                  </label>
                  <select
                    id="exam-subject-select"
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
                    htmlFor="exam-custom-subject"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Subject Name *
                  </label>
                  <input
                    id="exam-custom-subject"
                    type="text"
                    value={customSubjectName}
                    onChange={(e) => {
                      setCustomSubjectName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="e.g., Organic Chemistry"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className={singleExamType === OTHER_EXAM_TYPE_OPTION ? '' : 'sm:col-span-2'}>
                  <label
                    htmlFor="exam-type-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Exam Name / Type *
                  </label>
                  <select
                    id="exam-type-select"
                    value={singleExamType}
                    onChange={(e) => {
                      setSingleExamType(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    {EXAM_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value={OTHER_EXAM_TYPE_OPTION}>{OTHER_EXAM_TYPE_OPTION}</option>
                  </select>
                </div>

                {singleExamType === OTHER_EXAM_TYPE_OPTION && (
                  <div>
                    <label
                      htmlFor="exam-custom-type-input"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Custom Exam Name *
                    </label>
                    <input
                      id="exam-custom-type-input"
                      type="text"
                      value={singleCustomExamName}
                      onChange={(e) => {
                        setSingleCustomExamName(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="e.g., Semester Mock Evaluation"
                      className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span
                    id="exam-date-field-label"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Exam Date *
                  </span>
                  <button
                    type="button"
                    aria-labelledby="exam-date-field-label"
                    aria-expanded={calendarTarget?.kind === 'single'}
                    onClick={() => setCalendarTarget({ kind: 'single' })}
                    className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-sm text-[var(--text-main)] transition-colors hover:border-[var(--primary-cool)]"
                  >
                    <span className="truncate font-medium">
                      {examDate
                        ? `${singleDateInfo.dayName.slice(0, 3)}, ${singleDateInfo.formattedDate}`
                        : 'Select Exam Date'}
                    </span>
                    <Calendar
                      className="h-4 w-4 shrink-0 text-[var(--primary-text)]"
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="exam-time-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Start Time
                  </label>
                  <input
                    id="exam-time-input"
                    type="time"
                    value={examTime}
                    onChange={(e) => setExamTime(e.target.value)}
                    className="font-mono mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              </div>

              {examDate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Day:{' '}
                    <span className="font-semibold text-[var(--text-main)]">
                      {singleDateInfo.dayName}
                    </span>{' '}
                    · {singleDateInfo.formattedDate}
                  </span>
                  <span className="font-mono font-semibold text-[var(--primary-text)]">
                    {singleCountdownPreview.isPast
                      ? 'Past date'
                      : `${singleCountdownPreview.days}d : ${String(singleCountdownPreview.hours).padStart(2, '0')}h : ${String(singleCountdownPreview.minutes).padStart(2, '0')}m`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exam-shift-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Shift Label (Optional)
                  </label>
                  <input
                    id="exam-shift-input"
                    type="text"
                    value={shiftLabel}
                    onChange={(e) => setShiftLabel(e.target.value)}
                    placeholder="e.g., Morning Shift (09:30 – 12:30)"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exam-room-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Hall / Room (Optional)
                  </label>
                  <input
                    id="exam-room-input"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g., Hall A-204"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="exam-scope-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Syllabus / Chapters Included
                </label>
                <textarea
                  id="exam-scope-input"
                  rows={2}
                  value={syllabusScope}
                  onChange={(e) => setSyllabusScope(e.target.value)}
                  placeholder="List chapters or key units covered in this exam..."
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
              </div>

              {formError && (
                <p className="rounded-[10px] border border-[var(--accent-warm-border)] bg-[var(--accent-warm-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-warm-text)]">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-light)] bg-[var(--bg-canvas)] px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[10px] bg-[var(--primary-cool)] px-4 py-2 text-sm font-semibold text-[var(--primary-cool-contrast)] hover:bg-[var(--primary-cool-hover)]"
              >
                {isEditing ? 'Save Exam' : 'Add Exam'}
              </button>
            </div>
          </form>
        ) : activeTab === 'scan' && !isEditing ? (
          <DatesheetScannerTab
            subjects={subjects}
            existingExams={exams}
            onConfirmImport={(payload) => {
              onImportScannedExams(payload);
              onClose();
            }}
            onOpenCalendarForRow={(row, index) =>
              setCalendarTarget({
                kind: 'scan',
                rowId: row.rowId,
                currentDate: row.examDate,
                label: row.subjectName || `Row ${index + 1}`,
              })
            }
            onSwitchTab={(tab) => {
              setActiveTab(tab);
              setFormError('');
            }}
            onClose={onClose}
            calendarSelectedUpdate={scanCalendarUpdate}
          />
        ) : (
          /* Tab 2 (Bulk) & Tab 3 (Upload / Paste) */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {renderSharedExamTypeBar()}

              {activeTab === 'bulk' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Pre-filled with your existing subjects. Pick an exam date for each subject you want to schedule.
                    </p>
                    <button
                      type="button"
                      onClick={() => addEmptyRow('bulk')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Row</span>
                    </button>
                  </div>

                  {bulkRows.length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] p-8 text-center">
                      <p className="text-sm font-medium text-[var(--text-main)]">
                        No rows in table
                      </p>
                      <button
                        type="button"
                        onClick={() => addEmptyRow('bulk')}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-cool)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-cool-contrast)]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Row</span>
                      </button>
                    </div>
                  ) : (
                    renderEditableGrid(bulkRows, 'bulk')
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    {/* File Upload */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">
                            Upload CSV or Excel File
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            Supports <span className="font-mono">.csv</span>,{' '}
                            <span className="font-mono">.xlsx</span>, and{' '}
                            <span className="font-mono">.xls</span> sheets.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleDownloadSampleTemplate}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Download Sample Template</span>
                        </button>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                        onChange={handleFileUpload}
                        className="hidden"
                        aria-label="Upload CSV or Excel datesheet file"
                      />

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-7 text-center transition-colors hover:border-[var(--primary-cool)] hover:bg-[var(--primary-cool-soft)]"
                      >
                        <Upload
                          className="h-5 w-5 text-[var(--primary-text)]"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-[var(--text-main)]">
                          {uploadedFileName
                            ? `Selected: ${uploadedFileName} (Click to replace)`
                            : 'Click to choose .csv or .xlsx datesheet'}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Columns: Subject Name, Exam Date, Time, Shift Label, Chapters Included
                        </span>
                      </button>
                    </div>

                    {/* Multi-Line Paste Schedule */}
                    <div className="space-y-2.5">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">
                          Or Paste Multi-Line Schedule
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Paste rows from Excel, Google Sheets, or CSV (one exam per line).
                        </p>
                      </div>
                      <textarea
                        rows={4}
                        value={pastedSchedule}
                        onChange={(e) => setPastedSchedule(e.target.value)}
                        aria-label="Paste multi-line exam schedule"
                        placeholder={`Applied Mathematics, 2027-01-12, 09:30, Calculus & Linear Algebra\nPhysics & Electromagnetism, 2027-01-15, 14:00, Electrostatics`}
                        className="font-mono w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleParsePasted}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                        >
                          <span>Parse Pasted Schedule</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {parseMessage && (
                    <p className="rounded-[10px] border border-[var(--secondary-cool-border)] bg-[var(--secondary-cool-soft)] px-3.5 py-2 text-xs font-medium text-[var(--secondary-cool-text)]">
                      {parseMessage}
                    </p>
                  )}

                  {uploadRows.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-semibold text-[var(--text-main)]">
                          Editable Import Preview ({uploadRows.length}{' '}
                          {uploadRows.length === 1 ? 'row' : 'rows'})
                        </h4>
                        <button
                          type="button"
                          onClick={() => addEmptyRow('upload')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add Row</span>
                        </button>
                      </div>
                      {renderEditableGrid(uploadRows, 'upload')}
                    </div>
                  )}
                </div>
              )}

              {formError && (
                <p className="rounded-[10px] border border-[var(--accent-warm-border)] bg-[var(--accent-warm-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-warm-text)]">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--border-light)] bg-[var(--bg-canvas)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span className="text-xs text-[var(--text-muted)]">
                <span className="font-mono font-semibold text-[var(--text-main)]">
                  {readyRows.length}
                </span>{' '}
                {readyRows.length === 1 ? 'subject row' : 'subject rows'} ready to save
              </span>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkSave}
                  className="rounded-[10px] bg-[var(--primary-cool)] px-4 py-2 text-sm font-semibold text-[var(--primary-cool-contrast)] hover:bg-[var(--primary-cool-hover)]"
                >
                  Save Full Datesheet
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top-Layer Visual Calendar Popover Overlay */}
      {calendarTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#13111C]/45 p-4">
          <button
            type="button"
            aria-label="Close calendar date picker"
            onClick={() => setCalendarTarget(null)}
            className="fixed inset-0 cursor-default"
          />
          <div className="relative z-10">
            <CalendarDatePickerPopover
              value={calendarTarget.kind === 'single' ? examDate : calendarTarget.currentDate}
              heading={
                calendarTarget.kind === 'single'
                  ? 'Select Exam Date'
                  : `Exam Date · ${calendarTarget.label}`
              }
              onSelectDate={(newDate) => {
                if (calendarTarget.kind === 'single') {
                  setExamDate(newDate);
                  if (formError) setFormError('');
                } else if (calendarTarget.kind === 'scan') {
                  setScanCalendarUpdate((prev) => ({
                    rowId: calendarTarget.rowId,
                    date: newDate,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                } else {
                  updateRow(calendarTarget.tab, calendarTarget.rowId, {
                    examDate: newDate,
                  });
                }
              }}
              onClose={() => setCalendarTarget(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
