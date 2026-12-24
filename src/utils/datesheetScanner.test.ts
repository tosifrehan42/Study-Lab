import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamEntry, Subject } from '../types/study';
import {
  detectExamTypeFromText,
  enrichExtractedExams,
  fuzzyMatchSubject,
  parseDelimitedTextToMatrix,
  parseFlexibleExamDate,
  parseStructuredTableRows,
  parseUnstructuredScheduleText,
  validateScanFile,
} from './datesheetScanner';

const SAMPLE_SUBJECTS: Subject[] = [
  {
    id: 'subj-math',
    name: 'Applied Mathematics',
    code: 'MATH201',
    color: '#7C5CFC',
    order: 0,
    chapters: [],
  },
  {
    id: 'subj-phy',
    name: 'Physics & Electromagnetism',
    code: 'PHY102',
    color: '#4F46E5',
    order: 1,
    chapters: [],
  },
  {
    id: 'subj-chem',
    name: 'Organic Chemistry',
    code: 'CHM104',
    color: '#DB2777',
    order: 2,
    chapters: [],
  },
];

const EXISTING_EXAMS: ExamEntry[] = [
  {
    id: 'ex-1',
    subjectId: 'subj-math',
    subjectName: 'Applied Mathematics',
    examName: 'Half-Yearly / Mid-Term Exam',
    examDate: '2026-12-26',
    examTime: '09:30',
    shiftLabel: 'Morning Shift',
    syllabusScope: 'Chapters 1-3',
  },
];

test('parseFlexibleExamDate parses ISO, DMY, short month, long month, and flags ambiguous dates', () => {
  assert.deepEqual(parseFlexibleExamDate('2026-03-12'), {
    isoDate: '2026-03-12',
    ambiguous: false,
    rawText: '2026-03-12',
  });
  assert.equal(parseFlexibleExamDate('15/03/2026').isoDate, '2026-03-15');
  assert.equal(parseFlexibleExamDate('15/03/2026').ambiguous, false);
  assert.equal(parseFlexibleExamDate('05/06/2026').ambiguous, true);
  assert.equal(parseFlexibleExamDate('12-Mar-26').isoDate, '2026-03-12');
  assert.equal(parseFlexibleExamDate('March 12, 2026').isoDate, '2026-03-12');
  assert.equal(parseFlexibleExamDate('Thursday, 12th March 2026').isoDate, '2026-03-12');
  assert.equal(parseFlexibleExamDate('not-a-date').isoDate, '');
  assert.equal(parseFlexibleExamDate('not-a-date').ambiguous, true);
});

test('detectExamTypeFromText maps common exam keywords and falls back to custom', () => {
  assert.equal(detectExamTypeFromText('UT-2 Schedule').examType, 'Unit Test');
  assert.equal(detectExamTypeFromText('Periodic Test 1').examType, 'Periodic / Monthly Test');
  assert.equal(detectExamTypeFromText('Quarterly Exam').examType, 'Quarterly Exam');
  assert.equal(detectExamTypeFromText('Mid-Term 2026').examType, 'Half-Yearly / Mid-Term Exam');
  assert.equal(detectExamTypeFromText('Pre-Board Assessment').examType, 'Pre-Board Exam');
  assert.equal(detectExamTypeFromText('Annual Examination').examType, 'Yearly / Annual / Final Exam');
  assert.equal(detectExamTypeFromText('Lab Viva').examType, 'Practical / Viva');

  const custom = detectExamTypeFromText('Special Olympiad Round 1');
  assert.equal(custom.examType, 'Other / Custom');
  assert.equal(custom.customExamName, 'Special Olympiad Round 1');
});

test('fuzzyMatchSubject matches exact names, codes, abbreviations, and typos', () => {
  assert.equal(fuzzyMatchSubject('Applied Mathematics', SAMPLE_SUBJECTS).subject?.id, 'subj-math');
  assert.equal(fuzzyMatchSubject('MATH201', SAMPLE_SUBJECTS).subject?.id, 'subj-math');
  assert.equal(fuzzyMatchSubject('Maths', SAMPLE_SUBJECTS).subject?.id, 'subj-math');
  assert.equal(fuzzyMatchSubject('Phy', SAMPLE_SUBJECTS).subject?.id, 'subj-phy');
  assert.equal(fuzzyMatchSubject('Organic Chem', SAMPLE_SUBJECTS).subject?.id, 'subj-chem');
  assert.equal(fuzzyMatchSubject('World History', SAMPLE_SUBJECTS).subject, undefined);
});

test('enrichExtractedExams flags duplicates, new subjects, and missing dates accurately', () => {
  const rows = enrichExtractedExams(
    [
      {
        subjectName: 'Maths',
        examDate: '2026-12-26',
        examTime: '09:30',
        confidence: 'high',
      },
      {
        subjectName: 'Biology',
        examDate: '',
        confidence: 'low',
      },
    ],
    SAMPLE_SUBJECTS,
    EXISTING_EXAMS,
    'Half-Yearly Exam'
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].matchStatus, 'matched');
  assert.equal(rows[0].matchedSubjectId, 'subj-math');
  assert.equal(rows[0].duplicateExamId, 'ex-1');
  assert.equal(rows[0].selected, false);

  assert.equal(rows[1].matchStatus, 'new');
  assert.equal(rows[1].confidence, 'low');
  assert.ok(rows[1].warnings.length > 0);
});

test('parseUnstructuredScheduleText extracts rows from OCR-style and delimited text', () => {
  const text = [
    'PRE-BOARD EXAM DATESHEET',
    '12-Jan-2027 Monday | Applied Mathematics | 09:00 AM - 12:00 PM | Chapters 1-4',
    '15 Jan 2027 Physics & Electromagnetism 02:00 PM - 04:00 PM Afternoon Shift (Chapters 5-6)',
    '19/01/2027, Economics, 10:00, Macro Basics',
  ].join('\n');

  const result = parseUnstructuredScheduleText(text, SAMPLE_SUBJECTS, EXISTING_EXAMS, 'medium', 2027);
  assert.equal(result.documentExamType, 'Pre-Board Exam');
  assert.equal(result.rows.length, 3);
  assert.equal(result.rows[0].examDate, '2027-01-12');
  assert.equal(result.rows[0].matchStatus, 'matched');
  assert.equal(result.rows[1].examDate, '2027-01-15');
  assert.equal(result.rows[1].matchedSubjectId, 'subj-phy');
  assert.equal(result.rows[2].subjectName, 'Economics');
  assert.equal(result.rows[2].matchStatus, 'new');
});

test('validateScanFile checks supported extensions and file size limits', () => {
  assert.equal(validateScanFile({ name: 'notice.JPG', size: 50000 }).kind, 'image');
  assert.equal(validateScanFile({ name: 'datesheet.pdf', size: 50000 }).kind, 'pdf');
  assert.equal(validateScanFile({ name: 'plan.docx', size: 50000 }).kind, 'docx');
  assert.equal(validateScanFile({ name: 'sheet.xlsx', size: 50000 }).kind, 'spreadsheet');
  assert.equal(validateScanFile({ name: 'notes.exe', size: 50000 }).valid, false);
  assert.equal(validateScanFile({ name: 'huge.pdf', size: 11 * 1024 * 1024 }).valid, false);
});

test('parseStructuredTableRows maps CSV headers accurately, keeps empty-date rows, and preserves per-row exam types', () => {
  const csv = [
    'Subject,Exam Type,Date,Time,Chapters',
    'Applied Mathematics,Half-Yearly / Mid-Term Exam,2026-12-26,09:30,"Calculus, Eigen-Systems"',
    'Physics,Unit Test,14-Jan-27,14:00,Wave Optics & Interference',
    'Macroeconomics,Mid-Term Exam,2027-01-20,10:00,GDP & Monetary Policy',
    'Biology,Practical / Viva,,11:00,Cell Division & Genetics',
  ].join('\n');

  const matrix = parseDelimitedTextToMatrix(csv);
  const parsed = parseStructuredTableRows(matrix, SAMPLE_SUBJECTS, EXISTING_EXAMS, 2027);
  assert.ok(parsed);
  assert.equal(parsed.rows.length, 4);

  assert.equal(parsed.rows[0].duplicateExamId, 'ex-1');
  assert.equal(parsed.rows[0].examType, 'Half-Yearly / Mid-Term Exam');
  assert.equal(parsed.rows[0].syllabusScope, 'Calculus, Eigen-Systems');
  assert.equal(parsed.rows[0].shiftLabel, '');

  assert.equal(parsed.rows[1].matchedSubjectId, 'subj-phy');
  assert.equal(parsed.rows[1].examType, 'Unit Test');
  assert.equal(parsed.rows[1].syllabusScope, 'Wave Optics & Interference');
  assert.equal(parsed.rows[1].examTime, '14:00');
  assert.equal(parsed.rows[1].shiftLabel, '');

  assert.equal(parsed.rows[2].matchStatus, 'new');
  assert.equal(parsed.rows[2].examType, 'Half-Yearly / Mid-Term Exam');

  assert.equal(parsed.rows[3].subjectName, 'Biology');
  assert.equal(parsed.rows[3].examType, 'Practical / Viva');
  assert.equal(parsed.rows[3].examDate, '');
  assert.equal(parsed.rows[3].confidence, 'low');
  assert.ok(parsed.rows[3].warnings.some((w) => /missing/i.test(w)));
});
