import type { ExamEntry, Subject } from '../types/study';
import {
  enrichExtractedExams,
  parseDelimitedTextToMatrix,
  parseStructuredTableRows,
  parseUnstructuredScheduleText,
  type RawExtractedExamInput,
  type ScannedExamDraftRow,
  type ScanConfidence,
} from './datesheetScanner';
import { mapSheetRowsToDrafts } from './datesheetImport';

export type ScanStepId = 'upload' | 'read' | 'detect' | 'ready';

export interface ScanProgressUpdate {
  step: ScanStepId;
  message: string;
  percent?: number;
}

export interface RenderedPreviewPage {
  pageNumber: number;
  dataUrl: string;
}

export interface DatesheetExtractionResult {
  engine: 'ai-vision' | 'offline-ocr' | 'offline-pdf' | 'offline-spreadsheet' | 'offline-docx' | 'offline-text';
  rows: ScannedExamDraftRow[];
  documentTitle?: string;
  warning?: string;
  previewPages?: RenderedPreviewPage[];
  extractedTextSnippet?: string;
}

export class DatesheetExtractionError extends Error {
  readonly code:
    | 'AI_UNAVAILABLE'
    | 'AI_FAILED'
    | 'PASSWORD_PROTECTED'
    | 'BLURRY_OR_EMPTY'
    | 'UNSUPPORTED'
    | 'READ_FAILED';
  readonly canFallbackOffline: boolean;

  constructor(
    message: string,
    code: DatesheetExtractionError['code'],
    canFallbackOffline = false
  ) {
    super(message);
    this.name = 'DatesheetExtractionError';
    this.code = code;
    this.canFallbackOffline = canFallbackOffline;
  }
}

/**
 * Checks whether the server-side AI Vision route is available and configured.
 */
export async function checkAiVisionAvailability(): Promise<boolean> {
  try {
    const response = await fetch('/api/datesheet/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { aiVisionAvailable?: boolean };
    return Boolean(data.aiVisionAvailable);
  } catch {
    return false;
  }
}

/**
 * Loads an image File into an HTMLImageElement and renders it rotated by rotationDeg (0/90/180/270)
 * onto a canvas, returning a clean JPEG data URL + base64 string.
 */
export async function prepareRotatedImage(
  file: File,
  rotationDeg: number,
  maxDimension = 2000
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const normalizedRotation = ((rotationDeg % 360) + 360) % 360;
    const isQuarterTurn = normalizedRotation === 90 || normalizedRotation === 270;

    let srcWidth = img.naturalWidth || img.width;
    let srcHeight = img.naturalHeight || img.height;
    const largest = Math.max(srcWidth, srcHeight);
    if (largest > maxDimension) {
      const scale = maxDimension / largest;
      srcWidth = Math.round(srcWidth * scale);
      srcHeight = Math.round(srcHeight * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = isQuarterTurn ? srcHeight : srcWidth;
    canvas.height = isQuarterTurn ? srcWidth : srcHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((normalizedRotation * Math.PI) / 180);
    ctx.drawImage(img, -srcWidth / 2, -srcHeight / 2, srcWidth, srcHeight);

    const outMime: 'image/jpeg' | 'image/png' | 'image/webp' =
      file.type === 'image/png' && normalizedRotation === 0 && largest <= maxDimension
        ? 'image/png'
        : 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, 0.9);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { dataUrl, base64, mimeType: outMime };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Loads pdfjs-dist lazily and configures its worker using Vite's asset URL.
 */
async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  const workerUrlModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrlModule.default;
  return pdfjs;
}

/**
 * Renders up to maxPages of a PDF to PNG data URLs and extracts any embedded text.
 */
export async function inspectPdfDocument(
  file: File,
  maxPages = 4,
  onProgress?: (page: number, total: number) => void
): Promise<{ embeddedText: string; previewPages: RenderedPreviewPage[]; totalPages: number }> {
  const pdfjs = await loadPdfJs();
  const buffer = await file.arrayBuffer();

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  } catch (err) {
    const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (name === 'PasswordException' || msg.includes('password')) {
      throw new DatesheetExtractionError(
        'This PDF is password-protected. Please unlock it or upload a screenshot of the schedule instead.',
        'PASSWORD_PROTECTED',
        false
      );
    }
    throw new DatesheetExtractionError(
      'Could not read this PDF file. Please verify the file is not corrupted or try another format.',
      'READ_FAILED',
      false
    );
  }

  const pageCount = Math.min(doc.numPages, maxPages);
  const previewPages: RenderedPreviewPage[] = [];
  const textChunks: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    onProgress?.(p, pageCount);
    const page = await doc.getPage(p);

    // Extract text items grouped by Y line coordinate
    const textContent = await page.getTextContent();
    const linesByY = new Map<number, Array<{ x: number; text: string }>>();
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const transform = item.transform;
      const yBucket = Math.round((transform[5] ?? 0) / 4) * 4;
      const x = transform[4] ?? 0;
      const list = linesByY.get(yBucket) ?? [];
      list.push({ x, text: item.str.trim() });
      linesByY.set(yBucket, list);
    }

    const sortedLines = [...linesByY.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, cells]) =>
        cells
          .sort((a, b) => a.x - b.x)
          .map((c) => c.text)
          .join(' | ')
      );
    textChunks.push(...sortedLines);

    // Render page preview image for side-by-side verification (and scanned PDF OCR fallback)
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      previewPages.push({
        pageNumber: p,
        dataUrl: canvas.toDataURL('image/jpeg', 0.85),
      });
    }
  }

  return {
    embeddedText: textChunks.join('\n').trim(),
    previewPages,
    totalPages: doc.numPages,
  };
}

/**
 * Runs browser-side Tesseract.js OCR across one or more image data URLs.
 */
async function runBrowserOcr(
  imageSources: string[],
  onProgress?: (label: string, percent: number) => void
): Promise<{ text: string; confidence: ScanConfidence; meanScore: number }> {
  const Tesseract = await import('tesseract.js');
  const texts: string[] = [];
  let totalConf = 0;
  let count = 0;

  for (let i = 0; i < imageSources.length; i++) {
    const src = imageSources[i];
    if (!src) continue;
    const result = await Tesseract.recognize(src, 'eng', {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          const overall = ((i + msg.progress) / imageSources.length) * 100;
          onProgress?.(
            imageSources.length > 1
              ? `Reading page ${i + 1} of ${imageSources.length}...`
              : 'Reading text with OCR...',
            Math.round(overall)
          );
        }
      },
    });
    const pageText = result.data.text?.trim() ?? '';
    if (pageText) texts.push(pageText);
    if (typeof result.data.confidence === 'number') {
      totalConf += result.data.confidence;
      count += 1;
    }
  }

  const meanScore = count > 0 ? totalConf / count : 0;
  const confidence: ScanConfidence =
    meanScore >= 78 ? 'high' : meanScore >= 52 ? 'medium' : 'low';

  return {
    text: texts.join('\n').trim(),
    confidence,
    meanScore: Math.round(meanScore),
  };
}

/**
 * Calls the secure Express server endpoint (/api/datesheet/analyze) for Gemini AI Vision extraction.
 */
async function analyzeViaAiVision(
  file: File,
  kind: 'image' | 'pdf',
  rotationDeg: number,
  subjects: Subject[],
  existingExams: ExamEntry[],
  onProgress?: (update: ScanProgressUpdate) => void
): Promise<DatesheetExtractionResult> {
  onProgress?.({ step: 'upload', message: 'Preparing file for AI Vision analysis...' });

  let mimeType: string;
  let dataBase64: string;
  let previewPages: RenderedPreviewPage[] | undefined;

  if (kind === 'image') {
    const prepared = await prepareRotatedImage(file, rotationDeg, 2000);
    mimeType = prepared.mimeType;
    dataBase64 = prepared.base64;
    previewPages = [{ pageNumber: 1, dataUrl: prepared.dataUrl }];
  } else {
    // Validate PDF isn't password-protected and grab page previews for side-by-side verification
    onProgress?.({ step: 'read', message: 'Rendering PDF pages for preview...' });
    const inspected = await inspectPdfDocument(file, 4);
    previewPages = inspected.previewPages;
    const buffer = await file.arrayBuffer();
    mimeType = 'application/pdf';
    dataBase64 = arrayBufferToBase64(buffer);
  }

  onProgress?.({ step: 'detect', message: 'AI Vision is detecting subjects, dates, and shifts...' });

  let response: Response;
  try {
    response = await fetch('/api/datesheet/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType,
        dataBase64,
        existingSubjects: subjects.map((s) => s.name),
      }),
    });
  } catch {
    throw new DatesheetExtractionError(
      'Could not reach the AI Vision service. You can retry or switch to Offline OCR / Local Parser.',
      'AI_UNAVAILABLE',
      true
    );
  }

  if (response.status === 404 || response.status === 405) {
    throw new DatesheetExtractionError(
      'AI Vision server endpoint is unavailable in this environment (e.g., static hosting). Use Offline OCR / Local Parser instead.',
      'AI_UNAVAILABLE',
      true
    );
  }

  let payload: {
    error?: string;
    code?: string;
    documentTitle?: string;
    warning?: string;
    exams?: RawExtractedExamInput[];
  };
  try {
    payload = await response.json();
  } catch {
    throw new DatesheetExtractionError(
      'Received an invalid response from the AI Vision service. Try Offline OCR / Local Parser instead.',
      'AI_FAILED',
      true
    );
  }

  if (!response.ok) {
    throw new DatesheetExtractionError(
      payload.error || 'AI Vision extraction failed. Try Offline OCR / Local Parser instead.',
      payload.code === 'AI_KEY_MISSING' ? 'AI_UNAVAILABLE' : 'AI_FAILED',
      true
    );
  }

  const rawExams = Array.isArray(payload.exams) ? payload.exams : [];
  const rows = enrichExtractedExams(
    rawExams,
    subjects,
    existingExams,
    payload.documentTitle ?? ''
  );

  onProgress?.({ step: 'ready', message: 'Ready to review extracted exams.', percent: 100 });

  return {
    engine: 'ai-vision',
    rows,
    documentTitle: payload.documentTitle,
    warning: payload.warning,
    previewPages,
  };
}

/**
 * Extracts exam rows strictly in the browser (offline mode for images, PDFs, DOCX, spreadsheets, TXT).
 */
export async function analyzeDatesheetOffline(
  file: File,
  kind: 'image' | 'pdf' | 'spreadsheet' | 'docx' | 'text',
  rotationDeg: number,
  subjects: Subject[],
  existingExams: ExamEntry[],
  onProgress?: (update: ScanProgressUpdate) => void
): Promise<DatesheetExtractionResult> {
  onProgress?.({ step: 'upload', message: `Loading ${file.name}...` });

  if (kind === 'spreadsheet') {
    onProgress?.({ step: 'read', message: 'Reading spreadsheet rows...' });
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.csv')) {
      const text = await file.text();
      onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
      const matrix = parseDelimitedTextToMatrix(text);
      const structured = parseStructuredTableRows(matrix, subjects, existingExams);
      const parsed =
        structured ?? parseUnstructuredScheduleText(text, subjects, existingExams, 'high');
      onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
      return {
        engine: 'offline-spreadsheet',
        rows: parsed.rows,
        documentTitle: parsed.documentExamType || undefined,
        extractedTextSnippet: text.slice(0, 1200),
      };
    }

    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new DatesheetExtractionError(
        'The uploaded spreadsheet does not contain any sheets.',
        'BLURRY_OR_EMPTY'
      );
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });

    onProgress?.({ step: 'detect', message: 'Matching subjects and validating dates...' });
    const structured = parseStructuredTableRows(rawRows, subjects, existingExams);
    const enriched = structured
      ? structured.rows
      : enrichExtractedExams(
          mapSheetRowsToDrafts(rawRows, subjects).map((d) => ({
            subjectName: d.subjectName,
            examDate: d.examDate,
            examTime: d.examTime,
            shiftLabel: d.shiftLabel,
            syllabusScope: d.syllabusScope,
            confidence: d.examDate ? 'high' : 'low',
          })),
          subjects,
          existingExams
        );

    const snippet = rawRows
      .slice(0, 12)
      .map((r) => (Array.isArray(r) ? r.join(' | ') : ''))
      .filter(Boolean)
      .join('\n');

    onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
    return {
      engine: 'offline-spreadsheet',
      rows: enriched,
      extractedTextSnippet: snippet,
    };
  }

  if (kind === 'docx') {
    onProgress?.({ step: 'read', message: 'Extracting text from Word document...' });
    const mammoth = await import('mammoth');
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const text = result.value?.trim() ?? '';
    if (!text) {
      throw new DatesheetExtractionError(
        'No readable text was found inside this Word document.',
        'BLURRY_OR_EMPTY'
      );
    }
    onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
    const parsed = parseUnstructuredScheduleText(text, subjects, existingExams, 'medium');
    onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
    return {
      engine: 'offline-docx',
      rows: parsed.rows,
      documentTitle: parsed.documentExamType || undefined,
      extractedTextSnippet: text.slice(0, 1500),
    };
  }

  if (kind === 'text') {
    onProgress?.({ step: 'read', message: 'Reading text file...' });
    const text = (await file.text()).trim();
    if (!text) {
      throw new DatesheetExtractionError('The text file is empty.', 'BLURRY_OR_EMPTY');
    }
    onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
    const parsed = parseUnstructuredScheduleText(text, subjects, existingExams, 'high');
    onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
    return {
      engine: 'offline-text',
      rows: parsed.rows,
      documentTitle: parsed.documentExamType || undefined,
      extractedTextSnippet: text.slice(0, 1500),
    };
  }

  if (kind === 'pdf') {
    onProgress?.({ step: 'read', message: 'Reading PDF pages...' });
    const inspected = await inspectPdfDocument(file, 4, (page, total) => {
      onProgress?.({
        step: 'read',
        message: `Reading PDF page ${page} of ${total}...`,
        percent: Math.round((page / total) * 50),
      });
    });

    if (inspected.embeddedText.length >= 25) {
      onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
      const parsed = parseUnstructuredScheduleText(
        inspected.embeddedText,
        subjects,
        existingExams,
        'medium'
      );
      if (parsed.rows.length > 0) {
        onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
        return {
          engine: 'offline-pdf',
          rows: parsed.rows,
          documentTitle: parsed.documentExamType || undefined,
          previewPages: inspected.previewPages,
          extractedTextSnippet: inspected.embeddedText.slice(0, 1500),
          warning:
            inspected.totalPages > 4
              ? `Showing the first 4 of ${inspected.totalPages} pages.`
              : undefined,
        };
      }
    }

    // Scanned / image-only PDF: fall back to browser OCR on rendered page canvases
    if (inspected.previewPages.length === 0) {
      throw new DatesheetExtractionError(
        'No readable text or image pages were found in this PDF.',
        'BLURRY_OR_EMPTY'
      );
    }

    onProgress?.({ step: 'read', message: 'Scanned PDF detected — running browser OCR...', percent: 10 });
    const ocr = await runBrowserOcr(
      inspected.previewPages.map((p) => p.dataUrl),
      (label, percent) => onProgress?.({ step: 'read', message: label, percent })
    );

    if (!ocr.text || ocr.text.length < 10) {
      throw new DatesheetExtractionError(
        'Could not read text from this scanned PDF. The pages may be too blurry or rotated.',
        'BLURRY_OR_EMPTY'
      );
    }

    onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
    const parsed = parseUnstructuredScheduleText(
      ocr.text,
      subjects,
      existingExams,
      ocr.confidence
    );
    onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
    return {
      engine: 'offline-ocr',
      rows: parsed.rows,
      documentTitle: parsed.documentExamType || undefined,
      previewPages: inspected.previewPages,
      extractedTextSnippet: ocr.text.slice(0, 1500),
      warning:
        ocr.meanScore < 60
          ? `OCR confidence is low (${ocr.meanScore}%). Please verify every date and subject carefully.`
          : undefined,
    };
  }

  // Image OCR
  onProgress?.({ step: 'read', message: 'Preparing image for browser OCR...' });
  const prepared = await prepareRotatedImage(file, rotationDeg, 1800);
  const ocr = await runBrowserOcr([prepared.dataUrl], (label, percent) =>
    onProgress?.({ step: 'read', message: label, percent })
  );

  if (!ocr.text || ocr.text.length < 8) {
    throw new DatesheetExtractionError(
      'No readable text was detected in this photo. Try rotating, cropping closer, or taking a clearer, well-lit photo.',
      'BLURRY_OR_EMPTY'
    );
  }

  onProgress?.({ step: 'detect', message: 'Detecting subjects, dates, and shifts...' });
  const parsed = parseUnstructuredScheduleText(
    ocr.text,
    subjects,
    existingExams,
    ocr.confidence
  );
  onProgress?.({ step: 'ready', message: 'Ready to review.', percent: 100 });
  return {
    engine: 'offline-ocr',
    rows: parsed.rows,
    documentTitle: parsed.documentExamType || undefined,
    previewPages: [{ pageNumber: 1, dataUrl: prepared.dataUrl }],
    extractedTextSnippet: ocr.text.slice(0, 1500),
    warning:
      ocr.meanScore < 60
        ? `OCR confidence is low (${ocr.meanScore}%). Please review every row carefully before importing.`
        : undefined,
  };
}

/**
 * Orchestrates datesheet analysis:
 * - Structured files (.csv, .xlsx, .xls, .docx, .txt) always parse instantaneously client-side.
 * - Images & PDFs use AI Vision when enginePreference === 'ai', or browser PDF.js/Tesseract OCR when 'offline'.
 */
export async function analyzeDatesheetFile(params: {
  file: File;
  kind: 'image' | 'pdf' | 'spreadsheet' | 'docx' | 'text';
  rotationDeg: number;
  enginePreference: 'ai' | 'offline';
  subjects: Subject[];
  existingExams: ExamEntry[];
  onProgress?: (update: ScanProgressUpdate) => void;
}): Promise<DatesheetExtractionResult> {
  const { file, kind, rotationDeg, enginePreference, subjects, existingExams, onProgress } = params;

  if (kind === 'image' || kind === 'pdf') {
    if (enginePreference === 'ai') {
      return analyzeViaAiVision(file, kind, rotationDeg, subjects, existingExams, onProgress);
    }
  }

  return analyzeDatesheetOffline(file, kind, rotationDeg, subjects, existingExams, onProgress);
}
