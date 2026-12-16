import type { Subject } from '../types/study';
import { formatYyyyMmDd } from './studyLogic';

export interface BulkExamDraftRow {
  rowId: string;
  subjectId?: string;
  subjectName: string;
  examDate: string; // YYYY-MM-DD or ''
  examTime: string; // HH:MM
  shiftLabel: string;
  syllabusScope: string;
}

let draftCounter = 0;
export function nextDraftRowId(): string {
  draftCounter += 1;
  return `draft-${Date.now().toString(36)}-${draftCounter}`;
}

/**
 * Normalizes a date value from CSV, pasted text, JS Date, or Excel serial number into YYYY-MM-DD.
 */
export function normalizeParsedDate(raw: unknown): string {
  if (raw == null) return '';

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatYyyyMmDd(raw);
  }

  // Excel serial date number (days since 1899-12-30)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  const text = String(raw).trim();
  if (!text) return '';

  // Direct YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const yyyy = Number(isoMatch[1]);
    const mm = Number(isoMatch[2]);
    const dd = Number(isoMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (when first part > 12, or default DMY if numeric)
  const slashMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const yyyy = Number(slashMatch[3]);
    let mm = second;
    let dd = first;
    if (second > 12 && first <= 12) {
      mm = first;
      dd = second;
    }
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }

  // Natural date strings like "Dec 20, 2026" or "20 Jan 2027"
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return formatYyyyMmDd(parsed);
  }

  return '';
}

/**
 * Normalizes a time/shift cell into 24-hour HH:MM and optional shiftLabel.
 */
export function normalizeParsedTime(raw: unknown): {
  examTime: string;
  shiftLabel: string;
} {
  if (typeof raw === 'number' && raw >= 0 && raw < 1) {
    // Excel fraction of a day
    const totalMinutes = Math.round(raw * 24 * 60);
    const hh = Math.floor(totalMinutes / 60) % 24;
    const mm = totalMinutes % 60;
    const formatted = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    return {
      examTime: formatted,
      shiftLabel: hh < 12 ? 'Morning Shift' : 'Afternoon Shift',
    };
  }

  const text = String(raw ?? '').trim();
  if (!text) {
    return { examTime: '09:30', shiftLabel: 'Morning Shift' };
  }

  const time12Match = text.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (time12Match) {
    let hh = Number(time12Match[1]);
    const mm = Number(time12Match[2]);
    const meridiem = time12Match[3].toUpperCase();
    if (meridiem === 'PM' && hh < 12) hh += 12;
    if (meridiem === 'AM' && hh === 12) hh = 0;
    return {
      examTime: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      shiftLabel: text,
    };
  }

  const time24Match = text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (time24Match) {
    const hh = Math.min(23, Number(time24Match[1]));
    const mm = Math.min(59, Number(time24Match[2]));
    return {
      examTime: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      shiftLabel: text === `${time24Match[1]}:${time24Match[2]}` ? '' : text,
    };
  }

  return { examTime: '09:30', shiftLabel: text };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  if (delimiter !== ',') {
    return line.split(delimiter).map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isHeaderRow(cells: unknown[]): boolean {
  const joined = cells
    .slice(0, 3)
    .map((c) => String(c ?? '').toLowerCase())
    .join(' ');
  return (
    joined.includes('subject') &&
    (joined.includes('date') || joined.includes('time') || joined.includes('chapter'))
  );
}

function findMatchingSubjectId(subjectName: string, subjects: Subject[]): string | undefined {
  const target = subjectName.trim().toLowerCase();
  return subjects.find((s) => s.name.trim().toLowerCase() === target)?.id;
}

/**
 * Maps 2D spreadsheet/CSV rows into editable BulkExamDraftRow entries.
 * Supports 2+ columns:
 *  - [Subject, Date, Time/Shift?, Chapters?]
 *  - Or [Subject, Date, Time, Shift, Chapters] when 5+ columns match template
 */
export function mapSheetRowsToDrafts(
  rows: unknown[][],
  subjects: Subject[]
): BulkExamDraftRow[] {
  const drafts: BulkExamDraftRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;
    if (i === 0 && isHeaderRow(row)) continue;

    const subjectName = String(row[0] ?? '').trim();
    if (!subjectName) continue;

    const examDate = normalizeParsedDate(row[1]);
    const timeInfo = normalizeParsedTime(row[2]);

    // Support both 4-col (Subject, Date, Time/Shift, Chapters) and 5-col template
    // (Subject, Date, Time, Shift Label, Chapters)
    let shiftLabel = timeInfo.shiftLabel;
    let syllabusScope = '';

    if (row.length >= 5) {
      const col3 = String(row[3] ?? '').trim();
      if (col3) shiftLabel = col3;
      syllabusScope = row
        .slice(4)
        .map((c) => String(c ?? '').trim())
        .filter(Boolean)
        .join(', ');
    } else {
      syllabusScope = String(row[3] ?? '').trim();
    }

    drafts.push({
      rowId: nextDraftRowId(),
      subjectId: findMatchingSubjectId(subjectName, subjects),
      subjectName,
      examDate,
      examTime: timeInfo.examTime,
      shiftLabel,
      syllabusScope,
    });
  }

  return drafts;
}

/**
 * Parses pasted multi-line schedules or CSV text (comma, tab, or pipe delimited).
 */
export function parseDelimitedScheduleText(
  rawText: string,
  subjects: Subject[]
): BulkExamDraftRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const first = lines[0];
  let delimiter = ',';
  if (first.includes('\t')) delimiter = '\t';
  else if (first.includes('|')) delimiter = '|';

  const rows = lines.map((line) => splitCsvLine(line, delimiter));
  return mapSheetRowsToDrafts(rows, subjects);
}

/**
 * Generates a downloadable CSV sample datesheet template.
 */
export function generateSampleDatesheetCsv(): string {
  return [
    'Subject Name,Exam Date (YYYY-MM-DD),Time (HH:MM),Shift Label,Chapters Included',
    'Applied Mathematics,2027-01-12,09:30,Morning Shift (09:30 - 12:30),"Differential Calculus & Optimization; Linear Algebra"',
    'Physics & Electromagnetism,2027-01-15,14:00,Afternoon Shift (14:00 - 16:00),"Electrostatics & Gauss Law; Wave Optics"',
    'Computer Science & Algorithms,2027-01-19,10:00,Morning Shift (10:00 - 13:00),"Graph Algorithms & Dynamic Programming"',
  ].join('\n');
}
