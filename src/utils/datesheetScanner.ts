import type { ExamEntry, Subject } from '../types/study';
import {
  EXAM_TYPE_OPTIONS,
  OTHER_EXAM_TYPE_OPTION,
  formatYyyyMmDd,
} from './studyLogic';
import { nextDraftRowId, normalizeParsedTime } from './datesheetImport';

export type ScanConfidence = 'high' | 'medium' | 'low';

export type DuplicateResolution = 'skip' | 'replace';

export interface ScannedExamDraftRow {
  rowId: string;
  selected: boolean;
  subjectName: string;
  rawSubjectName: string;
  matchedSubjectId?: string;
  matchStatus: 'matched' | 'new';
  examType: string; // one of EXAM_TYPE_OPTIONS or OTHER_EXAM_TYPE_OPTION
  customExamName: string;
  examDate: string; // YYYY-MM-DD or ''
  rawDateText: string;
  examTime: string; // HH:MM
  shiftLabel: string;
  syllabusScope: string;
  confidence: ScanConfidence;
  warnings: string[];
  duplicateExamId?: string;
  duplicateExamLabel?: string;
  duplicateAction: DuplicateResolution;
}

export interface RawExtractedExamInput {
  subjectName?: string;
  examType?: string;
  examDate?: unknown;
  examTime?: unknown;
  shiftLabel?: string;
  syllabusScope?: string;
  confidence?: ScanConfidence;
  notes?: string;
}

export const SCAN_ACCEPTED_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf',
  '.csv',
  '.xlsx',
  '.xls',
  '.docx',
  '.txt',
] as const;

export const MAX_SCAN_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(year, month - 1, day);
  return (
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeTwoDigitYear(yy: number): number {
  return yy >= 70 ? 1900 + yy : 2000 + yy;
}

/**
 * Validates file type and size before reading or uploading.
 */
export function validateScanFile(file: { name: string; size: number; type?: string }): {
  valid: boolean;
  kind: 'image' | 'pdf' | 'spreadsheet' | 'docx' | 'text' | 'unsupported';
  error?: string;
} {
  const lower = file.name.trim().toLowerCase();
  const isImage =
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp');
  const isPdf = lower.endsWith('.pdf');
  const isSpreadsheet =
    lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls');
  const isDocx = lower.endsWith('.docx');
  const isText = lower.endsWith('.txt');

  if (!isImage && !isPdf && !isSpreadsheet && !isDocx && !isText) {
    return {
      valid: false,
      kind: 'unsupported',
      error:
        'Unsupported file format. Please upload an image (.jpg, .png, .webp), .pdf, .csv, .xlsx, .xls, .docx, or .txt file.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      kind: 'unsupported',
      error: 'The selected file appears to be empty.',
    };
  }

  if (file.size > MAX_SCAN_FILE_BYTES) {
    return {
      valid: false,
      kind: 'unsupported',
      error: 'File exceeds the 10 MB size limit. Please compress or crop the file and try again.',
    };
  }

  if (isImage) return { valid: true, kind: 'image' };
  if (isPdf) return { valid: true, kind: 'pdf' };
  if (isSpreadsheet) return { valid: true, kind: 'spreadsheet' };
  if (isDocx) return { valid: true, kind: 'docx' };
  return { valid: true, kind: 'text' };
}

/**
 * Formats byte size into a compact human-readable label.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parses diverse exam date strings (ISO, DMY/MDY, 12-Mar-26, March 12, 2026, Excel serial)
 * and flags ambiguous numeric dates (e.g. 05/06/2026).
 */
export function parseFlexibleExamDate(
  raw: unknown,
  referenceYear: number = new Date().getFullYear()
): {
  isoDate: string;
  ambiguous: boolean;
  rawText: string;
} {
  if (raw == null) return { isoDate: '', ambiguous: false, rawText: '' };

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const iso = formatYyyyMmDd(raw);
    return { isoDate: iso, ambiguous: false, rawText: iso };
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      const iso = toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      return { isoDate: iso, ambiguous: false, rawText: String(raw) };
    }
  }

  const rawText = String(raw).trim();
  if (!rawText) return { isoDate: '', ambiguous: false, rawText: '' };

  // Clean trailing/leading weekday prefixes and ordinal suffixes (12th, 3rd, 1st, 2nd)
  const cleaned = rawText
    .replace(/^(mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)[,.\s]+/i, '')
    .replace(/(\d{1,2})(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1) ISO: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return { isoDate: toIsoDate(y, m, d), ambiguous: false, rawText };
    }
    return { isoDate: '', ambiguous: true, rawText };
  }

  // 2) Numeric DD/MM/YYYY, DD-MM-YY, DD.MM.YYYY
  const numericMatch = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    const rawYear = Number(numericMatch[3]);
    const y = numericMatch[3].length === 2 ? normalizeTwoDigitYear(rawYear) : rawYear;

    let d = first;
    let m = second;
    let ambiguous = false;

    if (second > 12 && first <= 12) {
      m = first;
      d = second;
    } else if (first <= 12 && second <= 12 && first !== second) {
      // School datesheets in most regions use DD/MM/YYYY, so default DMY and mark ambiguous
      ambiguous = true;
    }

    if (isValidCalendarDate(y, m, d)) {
      return { isoDate: toIsoDate(y, m, d), ambiguous, rawText };
    }
    return { isoDate: '', ambiguous: true, rawText };
  }

  // 3) Day Month [Year]: "12 Mar 2026", "12-Mar-26", "12 March"
  const dmyTextMatch = cleaned.match(/^(\d{1,2})[\s/-]+([A-Za-z]{3,9})(?:[\s/-]+(\d{2}|\d{4}))?$/);
  if (dmyTextMatch) {
    const d = Number(dmyTextMatch[1]);
    const m = MONTH_NAME_MAP[dmyTextMatch[2].toLowerCase()];
    const hasYear = Boolean(dmyTextMatch[3]);
    const y = hasYear
      ? dmyTextMatch[3].length === 2
        ? normalizeTwoDigitYear(Number(dmyTextMatch[3]))
        : Number(dmyTextMatch[3])
      : referenceYear;
    if (m && isValidCalendarDate(y, m, d)) {
      return { isoDate: toIsoDate(y, m, d), ambiguous: !hasYear, rawText };
    }
  }

  // 4) Month Day [Year]: "March 12 2026", "Mar 12 26", "March 12"
  const mdyTextMatch = cleaned.match(/^([A-Za-z]{3,9})[\s/-]+(\d{1,2})(?:[\s/-]+(\d{2}|\d{4}))?$/);
  if (mdyTextMatch) {
    const m = MONTH_NAME_MAP[mdyTextMatch[1].toLowerCase()];
    const d = Number(mdyTextMatch[2]);
    const hasYear = Boolean(mdyTextMatch[3]);
    const y = hasYear
      ? mdyTextMatch[3].length === 2
        ? normalizeTwoDigitYear(Number(mdyTextMatch[3]))
        : Number(mdyTextMatch[3])
      : referenceYear;
    if (m && isValidCalendarDate(y, m, d)) {
      return { isoDate: toIsoDate(y, m, d), ambiguous: !hasYear, rawText };
    }
  }

  return { isoDate: '', ambiguous: true, rawText };
}

/**
 * Maps free-form exam titles/keywords into the standard EXAM_TYPE_OPTIONS dropdown
 * or 'Other / Custom' with preserved custom label.
 */
export function detectExamTypeFromText(rawText: string): {
  examType: string;
  customExamName: string;
} {
  const cleaned = rawText.trim();
  const lower = cleaned.toLowerCase();

  if (!lower) {
    return { examType: EXAM_TYPE_OPTIONS[0], customExamName: '' };
  }

  for (const option of EXAM_TYPE_OPTIONS) {
    if (lower === option.toLowerCase()) {
      return { examType: option, customExamName: '' };
    }
  }

  if (/\b(pre[\s-]?board|preboard|mock\s*board)\b/i.test(lower)) {
    return { examType: 'Pre-Board Exam', customExamName: '' };
  }
  if (/\b(half[\s-]?yearly|mid[\s-]?term|midterm|sa[\s-]?1|semester\s*mid)\b/i.test(lower)) {
    return { examType: 'Half-Yearly / Mid-Term Exam', customExamName: '' };
  }
  if (/\b(quarterly|quarter\s*exam|term\s*1\s*quarter)\b/i.test(lower)) {
    return { examType: 'Quarterly Exam', customExamName: '' };
  }
  if (/\b(periodic|monthly|pt[\s-]?\d+|class\s*test)\b/i.test(lower)) {
    return { examType: 'Periodic / Monthly Test', customExamName: '' };
  }
  if (/\b(unit\s*test|ut[\s-]?\d*)\b/i.test(lower)) {
    return { examType: 'Unit Test', customExamName: '' };
  }
  if (/\b(practical|viva|lab\s*exam|internal\s*assessment)\b/i.test(lower)) {
    return { examType: 'Practical / Viva', customExamName: '' };
  }
  if (/\b(yearly|annual|final|board\s*exam|end[\s-]?term|sa[\s-]?2)\b/i.test(lower)) {
    return { examType: 'Yearly / Annual / Final Exam', customExamName: '' };
  }

  return {
    examType: OTHER_EXAM_TYPE_OPTION,
    customExamName: cleaned,
  };
}

function normalizeMatchToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|of|and|paper|exam|test|subject|theory|practical|lab|part|code)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (curr[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j] ?? 0;
  }

  return prev[b.length] ?? Math.max(a.length, b.length);
}

const COMMON_SUBJECT_ALIASES: Record<string, string[]> = {
  maths: ['mathematics', 'math', 'applied mathematics'],
  math: ['mathematics', 'maths', 'applied mathematics'],
  phy: ['physics', 'physics and electromagnetism'],
  chem: ['chemistry', 'organic chemistry'],
  cs: ['computer science', 'computer', 'computing', 'algorithms'],
  comp: ['computer science', 'computer'],
  bio: ['biology'],
  eng: ['english'],
  econ: ['economics'],
  hist: ['history'],
  geo: ['geography'],
};

/**
 * Fuzzy-matches an extracted subject name against existing student subjects.
 */
export function fuzzyMatchSubject(
  rawSubjectName: string,
  subjects: Subject[]
): { subject?: Subject; score: number } {
  const inputRaw = rawSubjectName.trim().toLowerCase();
  if (!inputRaw || subjects.length === 0) return { score: 0 };

  const inputNorm = normalizeMatchToken(rawSubjectName);
  const inputTokens = new Set(inputNorm.split(' ').filter(Boolean));
  const aliasHints = COMMON_SUBJECT_ALIASES[inputNorm] ?? [];

  let bestSubject: Subject | undefined;
  let bestScore = 0;

  for (const subject of subjects) {
    const targetRaw = subject.name.trim().toLowerCase();
    const codeRaw = (subject.code ?? '').trim().toLowerCase();
    const targetNorm = normalizeMatchToken(subject.name);

    if (inputRaw === targetRaw || (codeRaw && inputRaw === codeRaw)) {
      return { subject, score: 1 };
    }
    if (inputNorm && targetNorm && inputNorm === targetNorm) {
      return { subject, score: 0.98 };
    }

    let score = 0;

    if (aliasHints.some((hint) => targetRaw.includes(hint) || targetNorm.includes(hint))) {
      score = Math.max(score, 0.86);
    }

    if (
      inputNorm.length >= 3 &&
      targetNorm.length >= 3 &&
      (targetNorm.includes(inputNorm) || inputNorm.includes(targetNorm))
    ) {
      score = Math.max(score, 0.84);
    }

    const targetTokens = new Set(targetNorm.split(' ').filter(Boolean));
    if (inputTokens.size > 0 && targetTokens.size > 0) {
      let overlap = 0;
      for (const token of inputTokens) {
        if (targetTokens.has(token)) {
          overlap += 1;
        } else {
          for (const targetToken of targetTokens) {
            if (
              token.length >= 4 &&
              targetToken.length >= 4 &&
              levenshteinDistance(token, targetToken) <= 1
            ) {
              overlap += 0.85;
              break;
            }
          }
        }
      }
      const tokenScore = overlap / Math.min(inputTokens.size, targetTokens.size);
      if (tokenScore >= 0.65) {
        score = Math.max(score, Math.min(0.92, tokenScore * 0.92));
      }
    }

    const maxLen = Math.max(inputNorm.length, targetNorm.length);
    if (maxLen >= 4) {
      const dist = levenshteinDistance(inputNorm, targetNorm);
      const sim = 1 - dist / maxLen;
      score = Math.max(score, sim);
    }

    if (score > bestScore) {
      bestScore = score;
      bestSubject = subject;
    }
  }

  if (bestSubject && bestScore >= 0.72) {
    return { subject: bestSubject, score: bestScore };
  }
  return { score: bestScore };
}

/**
 * Checks whether a candidate exam duplicates an existing datesheet entry (same subject + same date).
 */
export function findDuplicateExam(
  candidate: { matchedSubjectId?: string; subjectName: string; examDate: string },
  existingExams: ExamEntry[]
): ExamEntry | undefined {
  if (!candidate.examDate) return undefined;
  const candNorm = normalizeMatchToken(candidate.subjectName);

  return existingExams.find((ex) => {
    if (ex.examDate !== candidate.examDate) return false;
    if (candidate.matchedSubjectId && ex.subjectId && ex.subjectId === candidate.matchedSubjectId) {
      return true;
    }
    return normalizeMatchToken(ex.subjectName) === candNorm && candNorm.length > 0;
  });
}

/**
 * Converts raw extracted exam records (from AI Vision, OCR, PDF, DOCX, CSV, or XLSX)
 * into fully validated, fuzzy-matched, duplicate-checked ScannedExamDraftRow entries.
 */
export function enrichExtractedExams(
  rawExams: RawExtractedExamInput[],
  subjects: Subject[],
  existingExams: ExamEntry[],
  fallbackExamTypeText: string = '',
  referenceYear: number = new Date().getFullYear()
): ScannedExamDraftRow[] {
  const defaultType = detectExamTypeFromText(fallbackExamTypeText);

  return rawExams
    .map((raw) => {
      const rawSubjectName = String(raw.subjectName ?? '').trim();
      const match = fuzzyMatchSubject(rawSubjectName, subjects);
      const matchedSubjectId = match.subject?.id;
      const subjectName = match.subject?.name ?? rawSubjectName;

      const dateParsed = parseFlexibleExamDate(raw.examDate, referenceYear);
      const rawTimeInput =
        raw.examTime && String(raw.examTime).trim()
          ? raw.examTime
          : raw.shiftLabel && String(raw.shiftLabel).trim()
            ? raw.shiftLabel
            : '';
      const timeInfo = normalizeParsedTime(rawTimeInput);
      const rawShift = String(raw.shiftLabel ?? '').trim();
      const candidateShift = rawShift || timeInfo.shiftLabel;
      const shiftLabel = /^\d{1,2}:\d{2}$/.test(candidateShift) ? '' : candidateShift;

      const detectedType = raw.examType?.trim()
        ? detectExamTypeFromText(raw.examType)
        : defaultType;

      const warnings: string[] = [];
      let confidence: ScanConfidence = raw.confidence ?? 'high';

      if (!subjectName) {
        warnings.push('Missing subject name');
        confidence = 'low';
      }
      if (!dateParsed.isoDate) {
        warnings.push(
          dateParsed.rawText ? `Check date "${dateParsed.rawText}"` : 'Missing exam date'
        );
        confidence = 'low';
      } else if (dateParsed.ambiguous) {
        warnings.push(`Verify date format ("${dateParsed.rawText}")`);
        if (confidence === 'high') confidence = 'medium';
      }
      if (raw.confidence === 'low') {
        warnings.push('Low OCR confidence — verify text');
      }
      if (raw.notes?.trim()) {
        warnings.push(raw.notes.trim());
      }

      const duplicate = findDuplicateExam(
        { matchedSubjectId, subjectName, examDate: dateParsed.isoDate },
        existingExams
      );

      return {
        rowId: nextDraftRowId(),
        selected: !duplicate,
        subjectName,
        rawSubjectName,
        matchedSubjectId,
        matchStatus: matchedSubjectId ? ('matched' as const) : ('new' as const),
        examType: detectedType.examType,
        customExamName: detectedType.customExamName,
        examDate: dateParsed.isoDate,
        rawDateText: dateParsed.rawText,
        examTime: timeInfo.examTime,
        shiftLabel,
        syllabusScope: String(raw.syllabusScope ?? '').trim(),
        confidence,
        warnings,
        duplicateExamId: duplicate?.id,
        duplicateExamLabel: duplicate ? `${duplicate.examName} (${duplicate.examDate})` : undefined,
        duplicateAction: 'skip' as DuplicateResolution,
      };
    })
    .filter((row) => row.subjectName.length > 0 || row.rawDateText.length > 0);
}

/**
 * Re-runs subject matching and duplicate detection after a student edits a row inline.
 */
export function revalidateScannedRow(
  row: ScannedExamDraftRow,
  subjects: Subject[],
  existingExams: ExamEntry[]
): ScannedExamDraftRow {
  const match = fuzzyMatchSubject(row.subjectName, subjects);
  const matchedSubjectId =
    row.matchedSubjectId && subjects.some((s) => s.id === row.matchedSubjectId && s.name.trim().toLowerCase() === row.subjectName.trim().toLowerCase())
      ? row.matchedSubjectId
      : match.subject?.id;
  const duplicate = findDuplicateExam(
    { matchedSubjectId, subjectName: row.subjectName, examDate: row.examDate },
    existingExams
  );

  const warnings: string[] = [];
  if (!row.subjectName.trim()) warnings.push('Missing subject name');
  if (!row.examDate.trim()) warnings.push('Missing exam date');

  return {
    ...row,
    matchedSubjectId,
    matchStatus: matchedSubjectId ? 'matched' : 'new',
    duplicateExamId: duplicate?.id,
    duplicateExamLabel: duplicate ? `${duplicate.examName} (${duplicate.examDate})` : undefined,
    warnings,
    confidence: warnings.length > 0 ? 'low' : 'high',
  };
}

/**
 * Extracts raw exam candidate rows from unstructured OCR, PDF, DOCX, or TXT text
 * using flexible date, time/shift, and subject line detection.
 */
export function parseUnstructuredScheduleText(
  rawText: string,
  subjects: Subject[],
  existingExams: ExamEntry[],
  fallbackConfidence: ScanConfidence = 'medium',
  referenceYear: number = new Date().getFullYear()
): { documentExamType: string; rows: ScannedExamDraftRow[] } {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/[|]+/g, ' | ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let documentExamType = '';
  for (const line of lines.slice(0, 6)) {
    const detected = detectExamTypeFromText(line);
    if (detected.examType !== OTHER_EXAM_TYPE_OPTION) {
      documentExamType = detected.examType;
      break;
    }
  }

  const DATE_PATTERN =
    /\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2})|\d{1,2}(?:st|nd|rd|th)?[\s,/-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:[\s,/-]+(?:\d{4}|\d{2}))?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]+\d{1,2}(?:st|nd|rd|th)?(?:[\s,/-]+(?:\d{4}|\d{2}))?)\b/i;
  const TIME_RANGE_PATTERN =
    /\b(\d{1,2}:\d{2}\s*(?:AM|PM)?(?:\s*[-–—to]+\s*\d{1,2}:\d{2}\s*(?:AM|PM)?)?)\b/i;
  const SHIFT_PATTERN = /\b(morning|afternoon|evening|forenoon|lab\s*session)\s*(?:shift|session)?\b/i;
  const WEEKDAY_PATTERN =
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/gi;
  const HEADER_SKIP_PATTERN =
    /^(?:sr\.?\s*no|s\.?\s*no|date\s+day\s+subject|subject\s+date|date\s+subject|examination\s+datesheet|time\s*table|schedule|notice|circular|page\s+\d+)/i;

  const candidates: RawExtractedExamInput[] = [];

  for (const line of lines) {
    if (HEADER_SKIP_PATTERN.test(line)) continue;

    // Handle delimited CSV/tab/pipe lines cleanly
    if (line.includes('\t') || line.includes('|') || (line.match(/,/g)?.length ?? 0) >= 2) {
      const delimiter = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ',';
      const parts = line
        .split(delimiter)
        .map((p) => p.replace(/^["']|["']$/g, '').trim())
        .filter(Boolean);
      const dateIdx = parts.findIndex((p) => DATE_PATTERN.test(p));
      if (dateIdx !== -1 && parts.length >= 2) {
        const rawDate = parts[dateIdx].match(DATE_PATTERN)?.[0] ?? parts[dateIdx];
        const remaining = parts.filter((_, idx) => idx !== dateIdx);
        const timeIdx = remaining.findIndex(
          (p) => TIME_RANGE_PATTERN.test(p) || SHIFT_PATTERN.test(p)
        );
        const timePart = timeIdx !== -1 ? remaining[timeIdx] : '';
        const textParts = remaining
          .filter((_, idx) => idx !== timeIdx)
          .filter((p) => !/^\d{1,2}\.?$/.test(p) && p.replace(WEEKDAY_PATTERN, '').trim().length > 1);

        const subjectCandidate = (textParts[0] ?? '').replace(/^\d+[.)]\s*/, '').trim();
        const syllabusCandidate = textParts.slice(1).join('; ').trim();

        if (subjectCandidate) {
          candidates.push({
            subjectName: subjectCandidate,
            examType: documentExamType || undefined,
            examDate: rawDate,
            shiftLabel: timePart,
            syllabusScope: syllabusCandidate,
            confidence: fallbackConfidence,
          });
          continue;
        }
      }
    }

    // Free-form line containing a recognizable date
    const dateMatch = line.match(DATE_PATTERN);
    if (!dateMatch) continue;

    const rawDate = dateMatch[0];
    let remainder = line.replace(rawDate, ' ');

    const timeMatch = remainder.match(TIME_RANGE_PATTERN);
    let shiftLabel = '';
    if (timeMatch) {
      shiftLabel = timeMatch[1].trim();
      remainder = remainder.replace(timeMatch[0], ' ');
    }

    const shiftMatch = remainder.match(SHIFT_PATTERN);
    if (shiftMatch) {
      shiftLabel = shiftLabel ? `${shiftMatch[0]} (${shiftLabel})` : shiftMatch[0];
      remainder = remainder.replace(shiftMatch[0], ' ');
    }

    // Remove weekday tokens, leading serial numbers, and stray punctuation
    remainder = remainder
      .replace(WEEKDAY_PATTERN, ' ')
      .replace(/^\s*(?:\d{1,2}[.)]\s*)/, '')
      .replace(/^[\s\-–—:,.;/]+|[\s\-–—:,.;/]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!remainder || remainder.length < 2) continue;

    // Split optional chapters/notes after dash, colon, or parentheses mentioning ch/unit/chapter
    let subjectName = remainder;
    let syllabusScope = '';
    const chapSplit = remainder.match(/^(.*?)(?:\s[-–—:]\s|\s*\(([^)]*(?:ch|chapter|unit|lesson|topic|syllabus)[^)]*)\))/i);
    if (chapSplit) {
      if (chapSplit[2]) {
        subjectName = chapSplit[1].trim();
        syllabusScope = chapSplit[2].trim();
      } else if (chapSplit[1] && chapSplit[1].trim().length >= 3) {
        const after = remainder.slice(chapSplit[0].length).trim();
        if (after) {
          subjectName = chapSplit[1].trim();
          syllabusScope = after;
        }
      }
    }

    if (subjectName.length >= 2) {
      candidates.push({
        subjectName,
        examType: documentExamType || undefined,
        examDate: rawDate,
        shiftLabel,
        syllabusScope,
        confidence: fallbackConfidence,
      });
    }
  }

  return {
    documentExamType,
    rows: enrichExtractedExams(
      candidates,
      subjects,
      existingExams,
      documentExamType,
      referenceYear
    ),
  };
}

/**
 * Splits a CSV line respecting quoted fields and escaped quotes (RFC 4180).
 */
export function splitCsvLine(line: string, delimiter: ',' | '\t' | ';' = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses structured CSV/TSV text or 2D spreadsheet rows using header detection.
 * Preserves per-row Exam Type values and keeps rows with missing dates flagged for review.
 * Returns null if no recognizable header row is found so callers can fall back to free-form parsing.
 */
export function parseStructuredTableRows(
  rows: unknown[][],
  subjects: Subject[],
  existingExams: ExamEntry[],
  referenceYear: number = new Date().getFullYear()
): { documentExamType: string; rows: ScannedExamDraftRow[] } | null {
  if (rows.length === 0) return null;

  let headerRowIdx = -1;
  let subjectCol = -1;
  let examTypeCol = -1;
  let dateCol = -1;
  let timeCol = -1;
  let shiftCol = -1;
  let syllabusCol = -1;

  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const cells = (rows[i] ?? []).map((c) => String(c ?? '').trim().toLowerCase());
    if (cells.filter(Boolean).length < 2) continue;

    const findCol = (pattern: RegExp) => cells.findIndex((c) => pattern.test(c));
    const sIdx = findCol(/\b(subject|course|paper|module)\b/);
    const dIdx = findCol(/\b(date|exam date|scheduled)\b/);
    const etIdx = findCol(/\b(exam\s*type|exam\s*name|assessment|test\s*type|category|term)\b/);
    const tIdx = findCol(/\b(time|start\s*time|timing|slot)\b/);
    const shIdx = findCol(/\b(shift|session)\b/);
    const syIdx = findCol(/\b(chapter|chapters|syllabus|scope|topic|topics|units|notes)\b/);

    if (sIdx !== -1 && (dIdx !== -1 || etIdx !== -1 || syIdx !== -1)) {
      headerRowIdx = i;
      subjectCol = sIdx;
      examTypeCol = etIdx;
      dateCol = dIdx;
      timeCol = tIdx;
      shiftCol = shIdx;
      syllabusCol = syIdx;
      break;
    }
  }

  if (headerRowIdx === -1) return null;

  const candidates: RawExtractedExamInput[] = [];
  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const getCell = (idx: number) => (idx >= 0 ? row[idx] : '');
    const subjectName = String(getCell(subjectCol) ?? '').trim();
    const rawDate = getCell(dateCol);
    const hasContent = row.some((cell) => String(cell ?? '').trim().length > 0);
    if (!hasContent) continue;
    if (!subjectName && !String(rawDate ?? '').trim()) continue;

    const examType = examTypeCol >= 0 ? String(getCell(examTypeCol) ?? '').trim() : '';
    const examTime = timeCol >= 0 ? getCell(timeCol) : '';
    const shiftLabel = shiftCol >= 0 ? String(getCell(shiftCol) ?? '').trim() : '';
    const syllabusScope = syllabusCol >= 0 ? String(getCell(syllabusCol) ?? '').trim() : '';

    candidates.push({
      subjectName,
      examType: examType || undefined,
      examDate: rawDate as string | number,
      examTime: examTime as string | number,
      shiftLabel: shiftLabel || undefined,
      syllabusScope,
      confidence: String(rawDate ?? '').trim() ? 'high' : 'low',
    });
  }

  if (candidates.length === 0) return null;

  return {
    documentExamType: '',
    rows: enrichExtractedExams(candidates, subjects, existingExams, '', referenceYear),
  };
}

/**
 * Parses CSV/TSV text into a 2D array respecting quoted commas.
 */
export function parseDelimitedTextToMatrix(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const sample = lines[0];
  const delimiter: ',' | '\t' | ';' = sample.includes('\t')
    ? '\t'
    : sample.includes(';') && !sample.includes(',')
      ? ';'
      : ',';
  return lines.map((line) => splitCsvLine(line, delimiter));
}

/**
 * Resolves the effective exam name stored on an ExamEntry from a reviewed draft row.
 */
export function resolveDraftExamName(row: Pick<ScannedExamDraftRow, 'examType' | 'customExamName'>): string {
  if (row.examType === OTHER_EXAM_TYPE_OPTION) {
    return row.customExamName.trim() || 'Exam';
  }
  return row.examType.trim() || EXAM_TYPE_OPTIONS[0];
}
