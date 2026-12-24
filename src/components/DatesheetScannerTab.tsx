import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ExamEntry, Subject } from '../types/study';
import {
  analyzeDatesheetFile,
  analyzeDatesheetOffline,
  checkAiVisionAvailability,
  DatesheetExtractionError,
  type DatesheetExtractionResult,
  type RenderedPreviewPage,
  type ScanProgressUpdate,
  type ScanStepId,
} from '../utils/datesheetExtractors';
import {
  formatFileSize,
  revalidateScannedRow,
  resolveDraftExamName,
  SCAN_ACCEPTED_EXTENSIONS,
  validateScanFile,
  type ScannedExamDraftRow,
} from '../utils/datesheetScanner';
import { nextDraftRowId } from '../utils/datesheetImport';
import {
  clearReferenceFiles,
  listReferenceFiles,
  saveReferenceFile,
  type ReferenceFileSummary,
} from '../utils/referenceFileStore';
import {
  EXAM_TYPE_OPTIONS,
  OTHER_EXAM_TYPE_OPTION,
  formatExamDayDate,
} from '../utils/studyLogic';

export interface ScannedImportPayload {
  examsToAdd: Array<Omit<ExamEntry, 'id'>>;
  examsToReplace: Array<{ existingId: string; entry: Omit<ExamEntry, 'id'> }>;
  newSubjectNames: string[];
  autoCreateSubjects: boolean;
  sourceLabel: string;
}

interface DatesheetScannerTabProps {
  subjects: Subject[];
  existingExams: ExamEntry[];
  onConfirmImport: (payload: ScannedImportPayload) => void;
  onOpenCalendarForRow: (row: ScannedExamDraftRow, index: number) => void;
  onSwitchTab: (tab: 'single' | 'bulk' | 'upload') => void;
  onClose: () => void;
  calendarSelectedUpdate?: { rowId: string; date: string; seq: number } | null;
}

const PROGRESS_STEPS: Array<{ id: ScanStepId; label: string }> = [
  { id: 'upload', label: 'Uploading File' },
  { id: 'read', label: 'Reading Pages / OCR' },
  { id: 'detect', label: 'Detecting Subjects & Dates' },
  { id: 'ready', label: 'Ready to Review' },
];

type ScannerPhase = 'select' | 'analyzing' | 'review' | 'error';

export function DatesheetScannerTab({
  subjects,
  existingExams,
  onConfirmImport,
  onOpenCalendarForRow,
  onSwitchTab,
  onClose,
  calendarSelectedUpdate,
}: DatesheetScannerTabProps) {
  const [phase, setPhase] = useState<ScannerPhase>('select');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileKind, setFileKind] = useState<
    'image' | 'pdf' | 'spreadsheet' | 'docx' | 'text' | null
  >(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>('');
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [enginePreference, setEnginePreference] = useState<'ai' | 'offline'>('ai');

  const [progress, setProgress] = useState<ScanProgressUpdate>({
    step: 'upload',
    message: 'Preparing file...',
  });

  const [scanError, setScanError] = useState<{
    message: string;
    canFallbackOffline: boolean;
  } | null>(null);
  const [extractionWarning, setExtractionWarning] = useState<string>('');
  const [usedEngineLabel, setUsedEngineLabel] = useState<string>('');

  const [previewPages, setPreviewPages] = useState<RenderedPreviewPage[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [extractedSnippet, setExtractedSnippet] = useState<string>('');
  const [sourcePaneOpen, setSourcePaneOpen] = useState(true);

  const [draftRows, setDraftRows] = useState<ScannedExamDraftRow[]>([]);
  const [autoCreateSubjects, setAutoCreateSubjects] = useState(true);
  const [saveOriginalToIndexedDb, setSaveOriginalToIndexedDb] = useState(false);
  const [savedReferenceCount, setSavedReferenceCount] = useState(0);
  const [savedFilesOpen, setSavedFilesOpen] = useState(false);
  const [savedFiles, setSavedFiles] = useState<ReferenceFileSummary[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const lastCalendarSeqRef = useRef<number>(0);

  // Check server AI Vision status and IndexedDB reference count once
  useEffect(() => {
    let active = true;
    checkAiVisionAvailability().then((available) => {
      if (!active) return;
      setAiAvailable(available);
      if (!available) setEnginePreference('offline');
    });
    listReferenceFiles().then((files) => {
      if (!active) return;
      setSavedFiles(files);
      setSavedReferenceCount(files.length);
    });
    return () => {
      active = false;
    };
  }, []);

  // Create & revoke object URL for image preview cleanly
  useEffect(() => {
    if (!selectedFile || fileKind !== 'image') {
      setFilePreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setFilePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile, fileKind]);

  // Receive date updates selected from the parent CalendarDatePickerPopover
  useEffect(() => {
    if (!calendarSelectedUpdate || calendarSelectedUpdate.seq === lastCalendarSeqRef.current) {
      return;
    }
    lastCalendarSeqRef.current = calendarSelectedUpdate.seq;
    setDraftRows((prev) =>
      prev.map((row) =>
        row.rowId === calendarSelectedUpdate.rowId
          ? revalidateScannedRow(
              { ...row, examDate: calendarSelectedUpdate.date },
              subjects,
              existingExams
            )
          : row
      )
    );
  }, [calendarSelectedUpdate, subjects, existingExams]);

  const handleChooseFile = (file: File | undefined | null) => {
    if (!file) return;
    setScanError(null);
    setExtractionWarning('');

    const validation = validateScanFile(file);
    if (!validation.valid || validation.kind === 'unsupported') {
      setScanError({
        message: validation.error || 'Unsupported file format.',
        canFallbackOffline: false,
      });
      setSelectedFile(null);
      setFileKind(null);
      setPhase('error');
      return;
    }

    setSelectedFile(file);
    setFileKind(validation.kind);
    setRotationDeg(0);
    setPhase('select');
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    handleChooseFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleChooseFile(file);
  };

  const applyResult = (result: DatesheetExtractionResult) => {
    const engineLabels: Record<DatesheetExtractionResult['engine'], string> = {
      'ai-vision': 'AI Vision Scan',
      'offline-ocr': 'Offline Browser OCR',
      'offline-pdf': 'PDF Text Extractor',
      'offline-spreadsheet': 'Spreadsheet Parser',
      'offline-docx': 'Word Document Parser',
      'offline-text': 'Text Schedule Parser',
    };

    setUsedEngineLabel(engineLabels[result.engine]);
    setPreviewPages(result.previewPages ?? []);
    setActivePageIdx(0);
    setExtractedSnippet(result.extractedTextSnippet ?? '');
    setExtractionWarning(result.warning ?? '');

    if (result.rows.length === 0) {
      setScanError({
        message:
          result.warning ||
          'No exam dates or subjects were detected in this file. Try a clearer image, another file, or enter exams in the bulk table.',
        canFallbackOffline: result.engine === 'ai-vision',
      });
      setPhase('error');
      return;
    }

    setDraftRows(result.rows);
    setPhase('review');
  };

  const runAnalysis = async (forceOffline = false) => {
    if (!selectedFile || !fileKind) return;

    setScanError(null);
    setExtractionWarning('');
    setPhase('analyzing');
    setProgress({ step: 'upload', message: `Loading ${selectedFile.name}...` });

    try {
      const result = forceOffline
        ? await analyzeDatesheetOffline(
            selectedFile,
            fileKind,
            rotationDeg,
            subjects,
            existingExams,
            setProgress
          )
        : await analyzeDatesheetFile({
            file: selectedFile,
            kind: fileKind,
            rotationDeg,
            enginePreference,
            subjects,
            existingExams,
            onProgress: setProgress,
          });

      applyResult(result);
    } catch (err) {
      if (err instanceof DatesheetExtractionError) {
        setScanError({
          message: err.message,
          canFallbackOffline: err.canFallbackOffline,
        });
      } else {
        setScanError({
          message:
            err instanceof Error
              ? err.message
              : 'Could not analyze that file. Try another file or enter your schedule manually.',
          canFallbackOffline: fileKind === 'image' || fileKind === 'pdf',
        });
      }
      setPhase('error');
    }
  };

  const resetToUpload = () => {
    setSelectedFile(null);
    setFileKind(null);
    setRotationDeg(0);
    setDraftRows([]);
    setPreviewPages([]);
    setExtractedSnippet('');
    setExtractionWarning('');
    setScanError(null);
    setPhase('select');
  };

  const updateRow = (rowId: string, updates: Partial<ScannedExamDraftRow>) => {
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const merged = { ...row, ...updates };
        if (
          'subjectName' in updates ||
          'examDate' in updates ||
          'matchedSubjectId' in updates
        ) {
          return revalidateScannedRow(merged, subjects, existingExams);
        }
        return merged;
      })
    );
  };

  const removeRow = (rowId: string) => {
    setDraftRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const addMissingRow = () => {
    setDraftRows((prev) => [
      ...prev,
      {
        rowId: nextDraftRowId(),
        selected: true,
        subjectName: '',
        rawSubjectName: '',
        matchStatus: 'new',
        examType: EXAM_TYPE_OPTIONS[0],
        customExamName: '',
        examDate: '',
        rawDateText: '',
        examTime: '09:30',
        shiftLabel: 'Morning Shift',
        syllabusScope: '',
        confidence: 'low',
        warnings: ['Missing subject name', 'Missing exam date'],
        duplicateAction: 'skip',
      },
    ]);
  };

  const allSelected =
    draftRows.length > 0 && draftRows.every((row) => row.selected);

  const toggleSelectAll = () => {
    const next = !allSelected;
    setDraftRows((prev) => prev.map((row) => ({ ...row, selected: next })));
  };

  const importSummary = useMemo(() => {
    const validSelected = draftRows.filter(
      (row) => row.selected && row.subjectName.trim() && row.examDate.trim()
    );
    const toAdd = validSelected.filter((row) => !row.duplicateExamId);
    const toReplace = validSelected.filter(
      (row) => row.duplicateExamId && row.duplicateAction === 'replace'
    );
    const skippedDuplicates = validSelected.filter(
      (row) => row.duplicateExamId && row.duplicateAction === 'skip'
    );
    const missingDates = draftRows.filter(
      (row) => row.selected && (!row.subjectName.trim() || !row.examDate.trim())
    );
    const newSubjects = Array.from(
      new Set(
        [...toAdd, ...toReplace]
          .filter((row) => row.matchStatus === 'new')
          .map((row) => row.subjectName.trim())
          .filter(Boolean)
      )
    );

    return {
      totalActionable: toAdd.length + toReplace.length,
      toAdd,
      toReplace,
      skippedDuplicates,
      missingDates,
      newSubjects,
    };
  }, [draftRows]);

  const handleConfirm = async () => {
    if (importSummary.totalActionable === 0) return;

    const examsToAdd = importSummary.toAdd.map((row) => ({
      subjectId: row.matchedSubjectId,
      subjectName: row.subjectName.trim(),
      examName: resolveDraftExamName(row),
      examDate: row.examDate,
      examTime: row.examTime || '09:30',
      shiftLabel: row.shiftLabel.trim() || undefined,
      syllabusScope: row.syllabusScope.trim(),
    }));

    const examsToReplace = importSummary.toReplace.map((row) => ({
      existingId: row.duplicateExamId as string,
      entry: {
        subjectId: row.matchedSubjectId,
        subjectName: row.subjectName.trim(),
        examName: resolveDraftExamName(row),
        examDate: row.examDate,
        examTime: row.examTime || '09:30',
        shiftLabel: row.shiftLabel.trim() || undefined,
        syllabusScope: row.syllabusScope.trim(),
      },
    }));

    if (saveOriginalToIndexedDb && selectedFile) {
      await saveReferenceFile(selectedFile, importSummary.totalActionable);
      const updated = await listReferenceFiles();
      setSavedFiles(updated);
      setSavedReferenceCount(updated.length);
    }

    onConfirmImport({
      examsToAdd,
      examsToReplace,
      newSubjectNames: importSummary.newSubjects,
      autoCreateSubjects,
      sourceLabel: selectedFile?.name || 'your datesheet',
    });
    onClose();
  };

  const handleClearSavedFiles = async () => {
    await clearReferenceFiles();
    setSavedFiles([]);
    setSavedReferenceCount(0);
    setSavedFilesOpen(false);
  };

  const activeStepIndex = PROGRESS_STEPS.findIndex((s) => s.id === progress.step);
  const currentPreviewPage = previewPages[activePageIdx];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Hidden File & Camera Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={`${SCAN_ACCEPTED_EXTENSIONS.join(',')},image/*,application/pdf`}
        onChange={handleFileInput}
        className="hidden"
        aria-label="Choose datesheet image, PDF, or document file"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileInput}
        className="hidden"
        aria-label="Scan datesheet with device camera"
      />

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {/* PHASE 1: Select / Preview / Configure */}
        {phase === 'select' && (
          <div className="space-y-5">
            {/* Engine Mode Selector */}
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-light)] bg-[var(--bg-canvas)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-[var(--text-main)]">
                  Extraction Mode
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {fileKind && fileKind !== 'image' && fileKind !== 'pdf'
                    ? 'Structured spreadsheets, Word docs, and text files parse directly in your browser.'
                    : enginePreference === 'ai'
                      ? 'Uses server-side AI Vision for complex tables, photos, and scanned PDFs.'
                      : 'Runs PDF.js text extraction and Tesseract.js OCR right in your browser.'}
                </p>
              </div>
              <div
                className="inline-flex shrink-0 rounded-[10px] bg-[var(--bg-subtle)] p-1"
                role="group"
                aria-label="Datesheet extraction engine"
              >
                <button
                  type="button"
                  onClick={() => setEnginePreference('ai')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    enginePreference === 'ai'
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Vision</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEnginePreference('offline')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    enginePreference === 'offline'
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Offline OCR</span>
                </button>
              </div>
            </div>

            {aiAvailable === false && enginePreference === 'ai' && (
              <p className="flex items-start gap-2 rounded-xl border border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-gold-text)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  AI Vision is not currently active on this server. You can switch to{' '}
                  <strong>Offline OCR</strong> for browser-based scanning without any API key.
                </span>
              </p>
            )}

            {/* Drag-and-Drop Zone (when no file chosen yet) */}
            {!selectedFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  isDragging
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[var(--primary)]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-text)]">
                  <ScanLine className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="font-display mt-4 text-sm font-semibold text-[var(--text-main)]">
                  Drop your exam datesheet here
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
                  Images (<span className="font-mono">.jpg, .png, .webp</span>) · PDFs (
                  <span className="font-mono">.pdf</span>) · Spreadsheets &amp; Docs (
                  <span className="font-mono">.csv, .xlsx, .xls, .docx, .txt</span>) · Max 10 MB
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Choose File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-4 py-2 text-xs font-semibold text-[var(--primary-text)] hover:opacity-90"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan with Camera</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Selected File Preview Card */
              <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-canvas)] p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  {/* Thumbnail / Document Icon */}
                  <div className="flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-light)] bg-[var(--bg-surface)] sm:h-32 sm:w-36">
                    {fileKind === 'image' && filePreviewUrl ? (
                      <img
                        src={filePreviewUrl}
                        alt={`Preview of ${selectedFile.name}`}
                        style={{ transform: `rotate(${rotationDeg}deg)` }}
                        className="max-h-full max-w-full object-contain transition-transform duration-200"
                      />
                    ) : fileKind === 'pdf' ? (
                      <div className="flex flex-col items-center gap-1 text-[var(--primary-text)]">
                        <FileText className="h-9 w-9" aria-hidden="true" />
                        <span className="font-mono text-[10px] font-semibold uppercase">PDF</span>
                      </div>
                    ) : fileKind === 'spreadsheet' ? (
                      <div className="flex flex-col items-center gap-1 text-[var(--primary-text)]">
                        <FileSpreadsheet className="h-9 w-9" aria-hidden="true" />
                        <span className="font-mono text-[10px] font-semibold uppercase">Sheet</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[var(--primary-text)]">
                        <ImageIcon className="h-9 w-9" aria-hidden="true" />
                        <span className="font-mono text-[10px] font-semibold uppercase">Doc</span>
                      </div>
                    )}
                  </div>

                  {/* Metadata & Pre-Processing Controls */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-main)]">
                          {selectedFile.name}
                        </p>
                        <p className="font-mono mt-0.5 text-xs text-[var(--text-muted)]">
                          {formatFileSize(selectedFile.size)} · {fileKind?.toUpperCase()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={resetToUpload}
                        aria-label="Remove selected file"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {fileKind === 'image' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setRotationDeg((deg) => (deg - 90 + 360) % 360)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Rotate Left</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRotationDeg((deg) => (deg + 90) % 360)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Rotate Right</span>
                        </button>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Straighten sideways photos before scanning for best accuracy.
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                      >
                        Replace File
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Retake Photo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* IndexedDB Reference Files Summary */}
            {savedReferenceCount > 0 && (
              <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSavedFilesOpen((open) => !open)}
                    className="inline-flex items-center gap-2 font-medium text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  >
                    <HardDrive className="h-3.5 w-3.5 text-[var(--primary-text)]" aria-hidden="true" />
                    <span>
                      {savedReferenceCount} saved reference{' '}
                      {savedReferenceCount === 1 ? 'file' : 'files'} in browser storage (IndexedDB)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSavedFiles}
                    className="text-xs font-medium text-[var(--danger-text)] hover:underline"
                  >
                    Clear files
                  </button>
                </div>
                {savedFilesOpen && (
                  <ul className="mt-2.5 space-y-1.5 border-t border-[var(--border-light)] pt-2.5">
                    {savedFiles.map((f) => (
                      <li
                        key={f.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]"
                      >
                        <span className="truncate font-medium text-[var(--text-main)]">
                          {f.fileName}
                        </span>
                        <span className="font-mono shrink-0">
                          {formatFileSize(f.size)} · {f.examCount} exams
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* PHASE 2: Analyzing Progress Stepper */}
        {phase === 'analyzing' && (
          <div className="mx-auto max-w-lg py-10">
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-text)]">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              </div>
              <h3 className="font-display mt-4 text-base font-semibold text-[var(--text-main)]">
                Analyzing {selectedFile?.name}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{progress.message}</p>
            </div>

            {typeof progress.percent === 'number' && (
              <div className="mt-5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-200"
                    style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                  />
                </div>
                <p className="font-mono mt-1.5 text-right text-[11px] text-[var(--text-muted)]">
                  {progress.percent}%
                </p>
              </div>
            )}

            <ol className="mt-6 space-y-2.5">
              {PROGRESS_STEPS.map((step, idx) => {
                const isDone = activeStepIndex > idx;
                const isCurrent = activeStepIndex === idx;
                return (
                  <li
                    key={step.id}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      isCurrent
                        ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] font-semibold text-[var(--primary-text)]'
                        : isDone
                          ? 'border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-main)]'
                          : 'border-[var(--border-light)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                    ) : isCurrent ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <span className="font-mono inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[10px]">
                        {idx + 1}
                      </span>
                    )}
                    <span>{step.label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* PHASE 3: Error / Empty State */}
        {phase === 'error' && scanError && (
          <div className="mx-auto max-w-lg py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-gold-soft)] text-[var(--accent-gold-text)]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display mt-4 text-base font-semibold text-[var(--text-main)]">
              Could not finish scanning
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {scanError.message}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {scanError.canFallbackOffline && selectedFile && (
                <button
                  type="button"
                  onClick={() => runAnalysis(true)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry with Offline OCR</span>
                </button>
              )}
              <button
                type="button"
                onClick={resetToUpload}
                className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                Try Another File
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('bulk')}
                className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
              >
                Enter in Bulk Table
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('single')}
                className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
              >
                Add Manually
              </button>
            </div>
          </div>
        )}

        {/* PHASE 4: Side-by-Side Review & Confirm */}
        {phase === 'review' && (
          <div className="space-y-4">
            {/* Review Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-light)] pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--text-main)]">
                  Review &amp; Confirm ({draftRows.length}{' '}
                  {draftRows.length === 1 ? 'exam' : 'exams'} detected)
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--text-muted)]">{usedEngineLabel}</span>
                {selectedFile && (
                  <>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="max-w-[200px] truncate text-[var(--text-muted)]">
                      {selectedFile.name}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSourcePaneOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                >
                  {sourcePaneOpen ? (
                    <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{sourcePaneOpen ? 'Hide Source' : 'Show Source'}</span>
                </button>
                <button
                  type="button"
                  onClick={addMissingRow}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Missing Row</span>
                </button>
                <button
                  type="button"
                  onClick={resetToUpload}
                  className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  New File
                </button>
              </div>
            </div>

            {extractionWarning && (
              <p className="flex items-start gap-2 rounded-xl border border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] px-3.5 py-2 text-xs text-[var(--accent-gold-text)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{extractionWarning}</span>
              </p>
            )}

            {/* Options Strip */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--text-main)]">
                <input
                  type="checkbox"
                  checked={autoCreateSubjects}
                  onChange={(e) => setAutoCreateSubjects(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>
                  Auto-create missing subjects in Syllabus
                  {importSummary.newSubjects.length > 0 && (
                    <span className="ml-1 font-mono text-[var(--text-muted)]">
                      ({importSummary.newSubjects.length})
                    </span>
                  )}
                </span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={saveOriginalToIndexedDb}
                  onChange={(e) => setSaveOriginalToIndexedDb(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>Save original file for reference (IndexedDB)</span>
              </label>
            </div>

            {/* Side-by-Side Split */}
            <div
              className={`grid grid-cols-1 gap-4 ${
                sourcePaneOpen ? 'lg:grid-cols-[240px_1fr] xl:grid-cols-[260px_1fr]' : ''
              }`}
            >
              {/* Collapsible Original Source Preview */}
              {sourcePaneOpen && (
                <aside className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-canvas)] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Original Source
                    </span>
                    {previewPages.length > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={activePageIdx === 0}
                          onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
                          aria-label="Previous preview page"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {activePageIdx + 1}/{previewPages.length}
                        </span>
                        <button
                          type="button"
                          disabled={activePageIdx >= previewPages.length - 1}
                          onClick={() =>
                            setActivePageIdx((i) => Math.min(previewPages.length - 1, i + 1))
                          }
                          aria-label="Next preview page"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {currentPreviewPage ? (
                    <div className="overflow-hidden rounded-lg border border-[var(--border-light)] bg-white">
                      <img
                        src={currentPreviewPage.dataUrl}
                        alt={`Original datesheet page ${currentPreviewPage.pageNumber}`}
                        className="max-h-[420px] w-full object-contain"
                      />
                    </div>
                  ) : extractedSnippet ? (
                    <pre className="font-mono max-h-[380px] overflow-auto whitespace-pre rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {extractedSnippet}
                    </pre>
                  ) : (
                    <p className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-muted)]">
                      No visual preview available for this file.
                    </p>
                  )}
                </aside>
              )}

              {/* Editable Preview Table (Desktop) + Stacked Cards (Mobile) */}
              <div className="min-w-0">
                {draftRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center">
                    <p className="text-sm font-medium text-[var(--text-main)]">
                      No rows remaining
                    </p>
                    <button
                      type="button"
                      onClick={addMissingRow}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-contrast)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Row</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden overflow-x-auto rounded-xl border border-[var(--border-light)] md:block">
                      <table className="w-full min-w-[760px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[var(--border-light)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-muted)]">
                            <th className="w-9 px-2.5 py-2.5">
                              <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={toggleSelectAll}
                                aria-label="Select all extracted exams"
                                className="h-4 w-4 rounded accent-[var(--primary)]"
                              />
                            </th>
                            <th className="min-w-[180px] px-2.5 py-2.5">Subject &amp; Status</th>
                            <th className="min-w-[150px] px-2.5 py-2.5">Exam Type</th>
                            <th className="w-[152px] px-2.5 py-2.5">Date &amp; Day</th>
                            <th className="w-[116px] px-2.5 py-2.5">Time / Shift</th>
                            <th className="min-w-[150px] px-2.5 py-2.5">Chapters</th>
                            <th className="w-10 px-2.5 py-2.5 text-right">Del</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-light)] bg-[var(--bg-surface)] text-xs">
                          {draftRows.map((row, idx) => {
                            const dateInfo = row.examDate ? formatExamDayDate(row.examDate) : null;
                            const needsCheck =
                              !row.examDate || !row.subjectName.trim() || row.confidence === 'low' || row.warnings.length > 0;

                            return (
                              <tr
                                key={row.rowId}
                                className={`align-top ${
                                  !row.selected ? 'opacity-60' : ''
                                } ${
                                  needsCheck ? 'bg-[var(--accent-gold-soft)]/35' : ''
                                }`}
                              >
                                <td className="px-2.5 py-2.5">
                                  <input
                                    type="checkbox"
                                    checked={row.selected}
                                    onChange={(e) =>
                                      updateRow(row.rowId, { selected: e.target.checked })
                                    }
                                    aria-label={`Include row ${idx + 1} ${row.subjectName || 'exam'}`}
                                    className="mt-1.5 h-4 w-4 rounded accent-[var(--primary)]"
                                  />
                                </td>

                                <td className="px-2.5 py-2.5 space-y-1.5">
                                  <input
                                    type="text"
                                    value={row.subjectName}
                                    onChange={(e) =>
                                      updateRow(row.rowId, {
                                        subjectName: e.target.value,
                                        matchedSubjectId: undefined,
                                      })
                                    }
                                    aria-label={`Subject name for scanned row ${idx + 1}`}
                                    placeholder="Subject name..."
                                    className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-main)]"
                                  />
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                        row.matchStatus === 'matched'
                                          ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                                          : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      {row.matchStatus === 'matched' ? 'Matched' : 'New Subject'}
                                    </span>

                                    {needsCheck && (
                                      <span
                                        title={row.warnings.join(' · ')}
                                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-gold-text)]"
                                      >
                                        <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                        <span>Check Date/Text</span>
                                      </span>
                                    )}
                                  </div>

                                  {row.duplicateExamId && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      <span className="text-[10px] font-semibold text-[var(--danger-text)]">
                                        Duplicate:
                                      </span>
                                      <select
                                        value={row.duplicateAction}
                                        onChange={(e) =>
                                          updateRow(row.rowId, {
                                            duplicateAction: e.target.value as 'skip' | 'replace',
                                          })
                                        }
                                        aria-label={`Duplicate action for ${row.subjectName || `row ${idx + 1}`}`}
                                        className="rounded border border-[var(--danger-border)] bg-[var(--danger-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--danger-text)]"
                                      >
                                        <option value="skip">Skip</option>
                                        <option value="replace">Replace existing</option>
                                      </select>
                                    </div>
                                  )}
                                </td>

                                <td className="px-2.5 py-2.5 space-y-1.5">
                                  <select
                                    value={row.examType}
                                    onChange={(e) =>
                                      updateRow(row.rowId, { examType: e.target.value })
                                    }
                                    aria-label={`Exam type for scanned row ${idx + 1}`}
                                    className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs text-[var(--text-main)]"
                                  >
                                    {EXAM_TYPE_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                    <option value={OTHER_EXAM_TYPE_OPTION}>
                                      {OTHER_EXAM_TYPE_OPTION}
                                    </option>
                                  </select>
                                  {row.examType === OTHER_EXAM_TYPE_OPTION && (
                                    <input
                                      type="text"
                                      value={row.customExamName}
                                      onChange={(e) =>
                                        updateRow(row.rowId, { customExamName: e.target.value })
                                      }
                                      placeholder="Custom name..."
                                      aria-label={`Custom exam name for scanned row ${idx + 1}`}
                                      className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-main)]"
                                    />
                                  )}
                                </td>

                                <td className="px-2.5 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenCalendarForRow(row, idx)}
                                    aria-label={`Select date for scanned row ${idx + 1} ${row.subjectName}`}
                                    className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors hover:border-[var(--primary)] ${
                                      !row.examDate
                                        ? 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-text)]'
                                        : 'border-[var(--border-light)] bg-[var(--bg-canvas)] text-[var(--text-main)]'
                                    }`}
                                  >
                                    {dateInfo ? (
                                      <span className="truncate">
                                        <span className="font-mono font-semibold">
                                          {dateInfo.formattedDate}
                                        </span>{' '}
                                        <span className="text-[var(--text-muted)]">
                                          · {dateInfo.dayName.slice(0, 3)}
                                        </span>
                                      </span>
                                    ) : (
                                      <span className="font-semibold">Pick Date</span>
                                    )}
                                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                                  </button>
                                </td>

                                <td className="px-2.5 py-2.5 space-y-1.5">
                                  <input
                                    type="time"
                                    value={row.examTime}
                                    onChange={(e) =>
                                      updateRow(row.rowId, { examTime: e.target.value })
                                    }
                                    aria-label={`Exam time for scanned row ${idx + 1}`}
                                    className="font-mono w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-main)]"
                                  />
                                  <input
                                    type="text"
                                    value={row.shiftLabel}
                                    onChange={(e) =>
                                      updateRow(row.rowId, { shiftLabel: e.target.value })
                                    }
                                    placeholder="Shift (optional)"
                                    aria-label={`Shift label for scanned row ${idx + 1}`}
                                    className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-main)]"
                                  />
                                </td>

                                <td className="px-2.5 py-2.5">
                                  <input
                                    type="text"
                                    value={row.syllabusScope}
                                    onChange={(e) =>
                                      updateRow(row.rowId, { syllabusScope: e.target.value })
                                    }
                                    placeholder="Chapters..."
                                    aria-label={`Chapters for scanned row ${idx + 1}`}
                                    className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-main)]"
                                  />
                                </td>

                                <td className="px-2 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => removeRow(row.rowId)}
                                    aria-label={`Remove scanned row ${idx + 1}`}
                                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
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

                    {/* Mobile Stacked Review Cards */}
                    <div className="space-y-3 md:hidden">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded accent-[var(--primary)]"
                        />
                        <span>Select all ({draftRows.length})</span>
                      </label>
                      {draftRows.map((row, idx) => {
                        const dateInfo = row.examDate ? formatExamDayDate(row.examDate) : null;
                        const needsCheck =
                          !row.examDate || !row.subjectName.trim() || row.confidence === 'low' || row.warnings.length > 0;
                        return (
                          <div
                            key={row.rowId}
                            className={`space-y-2.5 rounded-xl border p-3.5 ${
                              needsCheck
                                ? 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)]/30'
                                : 'border-[var(--border-light)] bg-[var(--bg-surface)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex flex-1 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  onChange={(e) =>
                                    updateRow(row.rowId, { selected: e.target.checked })
                                  }
                                  className="h-4 w-4 rounded accent-[var(--primary)]"
                                />
                                <input
                                  type="text"
                                  value={row.subjectName}
                                  onChange={(e) =>
                                    updateRow(row.rowId, {
                                      subjectName: e.target.value,
                                      matchedSubjectId: undefined,
                                    })
                                  }
                                  placeholder="Subject name..."
                                  className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-main)]"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => removeRow(row.rowId)}
                                aria-label={`Remove row ${idx + 1}`}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                  row.matchStatus === 'matched'
                                    ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
                                    : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {row.matchStatus === 'matched' ? 'Matched' : 'New Subject'}
                              </span>
                              {needsCheck && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-gold-text)]">
                                  <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>Check Date/Text</span>
                                </span>
                              )}
                              {row.duplicateExamId && (
                                <select
                                  value={row.duplicateAction}
                                  onChange={(e) =>
                                    updateRow(row.rowId, {
                                      duplicateAction: e.target.value as 'skip' | 'replace',
                                    })
                                  }
                                  className="rounded border border-[var(--danger-border)] bg-[var(--danger-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--danger-text)]"
                                >
                                  <option value="skip">Duplicate: Skip</option>
                                  <option value="replace">Duplicate: Replace</option>
                                </select>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenCalendarForRow(row, idx)}
                                className="flex items-center justify-between gap-1 rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-left text-xs"
                              >
                                <span className="truncate font-mono font-medium">
                                  {dateInfo ? dateInfo.formattedDate : 'Pick Date'}
                                </span>
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                              </button>
                              <input
                                type="time"
                                value={row.examTime}
                                onChange={(e) =>
                                  updateRow(row.rowId, { examTime: e.target.value })
                                }
                                className="font-mono rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
                              />
                            </div>

                            <select
                              value={row.examType}
                              onChange={(e) =>
                                updateRow(row.rowId, { examType: e.target.value })
                              }
                              className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                            >
                              {EXAM_TYPE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value={OTHER_EXAM_TYPE_OPTION}>
                                {OTHER_EXAM_TYPE_OPTION}
                              </option>
                            </select>

                            <input
                              type="text"
                              value={row.syllabusScope}
                              onChange={(e) =>
                                updateRow(row.rowId, { syllabusScope: e.target.value })
                              }
                              placeholder="Chapters included..."
                              className="w-full rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-col gap-3 border-t border-[var(--border-light)] bg-[var(--bg-canvas)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="text-xs text-[var(--text-muted)]">
          {phase === 'review' ? (
            <>
              <span className="font-mono font-semibold text-[var(--text-main)]">
                {importSummary.totalActionable}
              </span>{' '}
              ready to import
              {importSummary.skippedDuplicates.length > 0 && (
                <span> · {importSummary.skippedDuplicates.length} duplicates skipped</span>
              )}
              {importSummary.missingDates.length > 0 && (
                <span className="text-[var(--accent-gold-text)]">
                  {' '}· {importSummary.missingDates.length} missing date/subject
                </span>
              )}
            </>
          ) : phase === 'select' ? (
            <span>Unverified rows are never auto-saved — you will review every entry first.</span>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
          >
            Cancel
          </button>

          {phase === 'select' && (
            <button
              type="button"
              disabled={!selectedFile}
              onClick={() => runAnalysis(false)}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ScanLine className="h-4 w-4" aria-hidden="true" />
              <span>Smart Analyze Datesheet</span>
            </button>
          )}

          {phase === 'review' && (
            <button
              type="button"
              disabled={importSummary.totalActionable === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                Confirm &amp; Import {importSummary.totalActionable}{' '}
                {importSummary.totalActionable === 1 ? 'Exam' : 'Exams'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
